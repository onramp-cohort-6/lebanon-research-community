import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  fileRules,
  type FilePurpose,
  type FileResponse,
  type UploadCreateRequest,
  type UploadCreateResponse,
} from '@repo/contracts';
import type { StoredFile } from '@repo/db';
import type { WorkspaceScope } from '../auth/guards/workspace.guard';
import { PrismaService } from '../database/prisma.service';
import { ONLY_MODERATORS_ADD, canAddPapers } from '../workspaces/club-rules';
import { StorageService } from '../storage/storage.service';
import { sniffContentType } from '../storage/sniff-content-type';
import { RateLimitService } from '../auth/rate-limit.service';
import { fileContentPath } from './file-paths';
import {
  ABANDONED_AFTER_MS,
  DOWNLOAD_URL_TTL_SECONDS,
  EXTENSION,
  KEY_PREFIX,
  UPLOAD_URL_TTL_SECONDS,
  UPLOADS_PER_HOUR,
} from './files.constants';

// Drops path parts and control characters; the name is only ever displayed
function cleanFileName(name: string) {
  const base = name.split(/[\\/]/).pop() ?? 'file';
  // eslint-disable-next-line no-control-regex
  return base.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200) || 'file';
}

export function toFileResponse(file: StoredFile): FileResponse {
  return {
    id: file.id,
    purpose: file.purpose as FilePurpose, // guaranteed by stored_file_purpose_check
    contentType: file.contentType,
    sizeBytes: file.sizeBytes,
    originalName: file.originalName,
    url: fileContentPath(file.id),
  };
}

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly rateLimit: RateLimitService,
  ) {}

  /**
   * Step 1 of an upload: records a PENDING file and returns a signed URL the
   * browser PUTs the bytes to. Type and size are checked against the purpose.
   */
  async createUpload(
    ownerId: string,
    body: UploadCreateRequest,
  ): Promise<UploadCreateResponse> {
    const rules = fileRules[body.purpose];
    if (!rules.contentTypes.includes(body.contentType)) {
      throw new BadRequestException(
        `This file type is not accepted here. Use ${rules.contentTypes.map((t) => EXTENSION[t]).join(', ')}.`,
      );
    }
    if (body.sizeBytes > rules.maxBytes) {
      throw new BadRequestException(
        `The file is too large. The limit is ${rules.maxBytes / (1024 * 1024)} MB.`,
      );
    }
    if (body.workspaceId) {
      await this.requireCanAddPapers(ownerId, body.workspaceId);
    }
    await this.rateLimit.consume(
      `uploads:user:${ownerId}`,
      UPLOADS_PER_HOUR,
      3600,
      'You have uploaded a lot of files in the last hour. Try again later.',
    );

    const objectKey = `${KEY_PREFIX[body.purpose]}/${randomUUID()}${EXTENSION[body.contentType]}`;
    // stored_file is under row-level security (task-26): a file is written
    // and read by its owner in forUser, so the policy can tie it to them
    const file = await this.prisma.forUser(ownerId, (tx) =>
      tx.storedFile.create({
        data: {
          ownerId,
          purpose: body.purpose,
          objectKey,
          contentType: body.contentType,
          sizeBytes: body.sizeBytes,
          originalName: cleanFileName(body.fileName),
          workspaceId: body.workspaceId ?? null, // set only for PAPER_PDF (contract)
        },
      }),
    );

    const { url, headers } = await this.storage.presignUpload(
      objectKey,
      body.contentType,
      body.sizeBytes,
      UPLOAD_URL_TTL_SECONDS,
    );
    return {
      fileId: file.id,
      uploadUrl: url,
      headers,
      expiresAt: new Date(
        Date.now() + UPLOAD_URL_TTL_SECONDS * 1000,
      ).toISOString(),
    };
  }

  /**
   * Step 2: checks what was uploaded and marks the file READY. The object must
   * exist, match the declared size, and really be the declared type (first
   * bytes). A file that fails is deleted. Calling it again is harmless.
   */
  async complete(ownerId: string, fileId: string): Promise<FileResponse> {
    // Two short forUser calls: the storage checks between them are not
    // database work, so no transaction is held across them
    const file = await this.prisma.forUser(ownerId, (tx) =>
      tx.storedFile.findFirst({ where: { id: fileId, ownerId } }),
    );
    if (!file) throw new NotFoundException('File not found');
    if (file.status === 'READY') return toFileResponse(file);

    const size = await this.storage.sizeOf(file.objectKey);
    if (size === null) {
      throw new BadRequestException(
        'Nothing was uploaded for this file yet. Upload it, then try again.',
      );
    }

    const actualType = sniffContentType(
      await this.storage.readHead(file.objectKey, 16),
    );
    if (size !== file.sizeBytes || actualType !== file.contentType) {
      await this.remove(file);
      throw new BadRequestException(
        size !== file.sizeBytes
          ? 'The uploaded file does not match its declared size. Upload it again.'
          : 'The file content does not match its type. Upload a real PDF or image.',
      );
    }

    const ready = await this.prisma.forUser(ownerId, (tx) =>
      tx.storedFile.update({
        where: { id: file.id },
        data: { status: 'READY', uploadedAt: new Date() },
      }),
    );
    return toFileResponse(ready);
  }

  /**
   * A short-lived signed link to a READY file, after checking who may read it.
   * Avatars are visible to every signed-in user, paper PDFs to their
   * workspace's members. Attachments stay with their owner until posts exist;
   * then the post's visibility decides (docs/DATABASE_DESIGN.md §11).
   */
  async downloadUrl(
    viewerId: string,
    fileId: string,
  ): Promise<{ url: string; cacheControl: string }> {
    // In forUser: row-level security shows a paper PDF only to its
    // workspace's members (and its uploader), so the check below is the
    // first lock and the database the second
    const file = await this.prisma.forUser(viewerId, (tx) =>
      tx.storedFile.findFirst({ where: { id: fileId, status: 'READY' } }),
    );
    // A paper PDF opens only for its workspace's members, its uploader
    // included only while a member (ARCHITECTURE.md, Dec 18, task-17)
    const visible =
      file &&
      (file.purpose === 'AVATAR' ||
        (file.workspaceId
          ? await this.isMember(viewerId, file.workspaceId)
          : file.ownerId === viewerId));
    // 404 for both "missing" and "not yours", so ids cannot be probed
    if (!visible) throw new NotFoundException('File not found');

    // An avatar is public to anyone signed in, so the browser may keep it.
    // Anything else is private: never cached, so a second account on a shared
    // browser cannot open it from the cache without the membership check.
    const cacheControl =
      file.purpose === 'AVATAR'
        ? `private, max-age=${DOWNLOAD_URL_TTL_SECONDS - 60}`
        : 'no-store';
    const url = await this.storage.presignDownload(file.objectKey, {
      contentType: file.contentType,
      fileName: file.originalName,
      expiresIn: DOWNLOAD_URL_TTL_SECONDS,
      cacheControl:
        file.purpose === 'AVATAR' ? 'private, max-age=3600' : 'no-store',
    });
    return { url, cacheControl };
  }

  // Files are reached by id from any route, so these two membership reads
  // run outside forWorkspace (an exception listed in AGENTS.md)
  private async isMember(userId: string, workspaceId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: { role: true },
    });
    return membership !== null;
  }

  /** Who adds papers to a library also uploads its PDFs (task-117). */
  private async requireCanAddPapers(userId: string, workspaceId: string) {
    const membership = await this.prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: { role: true, workspace: { select: { paperAddPolicy: true } } },
    });
    // 404 for a non-member, as WorkspaceGuard answers
    if (!membership) throw new NotFoundException('Workspace not found.');
    if (!canAddPapers(membership.role, membership.workspace.paperAddPolicy)) {
      throw new ForbiddenException(ONLY_MODERATORS_ADD);
    }
  }

  /** A READY file of this owner and purpose, for attaching it somewhere. */
  async requireReady(ownerId: string, fileId: string, purpose: FilePurpose) {
    const file = await this.prisma.forUser(ownerId, (tx) =>
      tx.storedFile.findFirst({
        where: { id: fileId, ownerId, purpose, status: 'READY' },
      }),
    );
    if (!file) {
      throw new BadRequestException('Upload the file first, then use it here.');
    }
    return file;
  }

  /**
   * Deletes the object, then the row. If the object delete fails the row
   * stays, so the cleanup job retries instead of leaving an orphan object.
   * The row is deleted by its owner (forUser), or, given a scope, by a member
   * of the club it belongs to (a draft's PDF removed with its paper): the
   * two cases row-level security allows (task-26).
   */
  async remove(
    file: Pick<StoredFile, 'id' | 'objectKey' | 'ownerId'>,
    scope?: WorkspaceScope,
  ): Promise<void> {
    await this.storage.delete(file.objectKey);
    const where = { where: { id: file.id } };
    if (scope) {
      await this.prisma.forWorkspace(scope.workspaceId, scope.userId, (tx) =>
        tx.storedFile.deleteMany(where),
      );
    } else {
      await this.prisma.forUser(file.ownerId, (tx) =>
        tx.storedFile.deleteMany(where),
      );
    }
  }

  /**
   * Deletes uploads never completed, avatars nobody uses (never used or
   * replaced) and paper PDFs no paper points at (never added to a library, or
   * left behind when removing a draft could not delete the object). Runs
   * from the files queue every hour, in batches.
   */
  async cleanupAbandoned(batchSize = 200): Promise<number> {
    const cutoff = new Date(Date.now() - ABANDONED_AFTER_MS);
    // A system job across every user and club: row-level security would hide
    // these rows, so a SECURITY DEFINER function lists them (id, key and
    // owner only), and each is then removed by its owner (task-26)
    const files = await this.prisma.$queryRaw<
      { id: string; objectKey: string; ownerId: string }[]
    >`SELECT id::text AS id, object_key AS "objectKey", owner_id::text AS "ownerId"
      FROM app.abandoned_files(${cutoff}::timestamptz, ${batchSize}::int)`;

    let removed = 0;
    for (const file of files) {
      try {
        // Claimed first, so a file attached since it was listed is kept
        const [claim] = await this.prisma.$queryRaw<{ claimed: boolean }[]>`
          SELECT app.claim_abandoned_file(${file.id}::uuid, ${cutoff}::timestamptz) AS claimed`;
        if (!claim?.claimed) continue;
        await this.remove(file);
        removed++;
      } catch (error) {
        this.logger.warn(`Could not remove file ${file.id}: ${String(error)}`);
      }
    }
    if (removed) this.logger.log(`Removed ${removed} abandoned files`);
    return removed;
  }
}
