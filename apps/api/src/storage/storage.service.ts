import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  CreateBucketCommand,
  PutBucketCorsCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

function clientConfig(endpoint: string | undefined): S3ClientConfig {
  return {
    region: process.env.S3_REGION ?? 'auto',
    endpoint,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
    },
    // Every call is bounded; "standard" retries use exponential backoff with jitter
    maxAttempts: 3,
    retryMode: 'standard',
    requestHandler: { connectionTimeout: 3_000, requestTimeout: 10_000 },
  };
}

function isNotFound(error: unknown) {
  return (
    error instanceof S3ServiceException &&
    (error.$metadata.httpStatusCode === 404 ||
      error.name === 'NotFound' ||
      error.name === 'NoSuchKey')
  );
}

/**
 * The only code that talks to object storage. Bytes never pass through the
 * API: browsers upload and download with short-lived signed URLs.
 */
@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  private readonly bucket = process.env.S3_BUCKET;
  // Server-side calls (head, read, delete) use the internal endpoint
  private readonly client = new S3Client(clientConfig(process.env.S3_ENDPOINT));
  // Signed URLs embed the host, so they are signed for the browser's endpoint
  private readonly signer = new S3Client(
    clientConfig(process.env.S3_PUBLIC_ENDPOINT ?? process.env.S3_ENDPOINT),
  );

  /**
   * Local storage starts empty: create the bucket and let the web app upload
   * to it, so setup stays one command. In production the bucket and its CORS
   * rule are configured once by hand (docs/DATABASE_DESIGN.md §11).
   */
  async onModuleInit() {
    if (process.env.NODE_ENV === 'production') return;
    // The storage container may still be starting; try for about 20 seconds
    for (let attempt = 1; attempt <= 10; attempt++) {
      try {
        await this.ensureBucket();
        return;
      } catch (error) {
        if (attempt === 10) {
          this.logger.warn(
            `Object storage is not reachable; uploads will fail until it is (${String(error)})`,
          );
          return;
        }
        await new Promise((r) => setTimeout(r, 2_000));
      }
    }
  }

  private async ensureBucket() {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch (error) {
      if (!isNotFound(error)) throw error;
      await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
      this.logger.log(`Created bucket ${this.bucket}`);
    }
    // Browsers PUT to signed URLs and read redirects, so the bucket needs CORS
    await this.client.send(
      new PutBucketCorsCommand({
        Bucket: this.bucket,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: [process.env.APP_URL],
              AllowedMethods: ['GET', 'PUT'],
              AllowedHeaders: ['content-type'],
              MaxAgeSeconds: 3600,
            },
          ],
        },
      }),
    );
  }

  /**
   * A URL the browser PUTs the file to. Type and length are signed, so the
   * storage service refuses a different type or size; the browser sets
   * Content-Length itself from the file.
   */
  async presignUpload(
    key: string,
    contentType: string,
    sizeBytes: number,
    expiresIn: number,
  ) {
    const url = await getSignedUrl(
      this.signer,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
        ContentLength: sizeBytes,
      }),
      {
        expiresIn,
        signableHeaders: new Set(['content-type', 'content-length']),
      },
    );
    return { url, headers: { 'Content-Type': contentType } };
  }

  /** A URL the browser reads the file from, served with the stored type. */
  presignDownload(
    key: string,
    opts: {
      contentType: string;
      fileName: string;
      expiresIn: number;
      cacheControl: string;
    },
  ) {
    // Quotes and non-ASCII characters are not safe in the header's plain form
    const ascii = opts.fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
    return getSignedUrl(
      this.signer,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentType: opts.contentType,
        ResponseContentDisposition: `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(opts.fileName)}`,
        ResponseCacheControl: opts.cacheControl,
      }),
      { expiresIn: opts.expiresIn },
    );
  }

  /** Size of an uploaded object, or null when nothing was uploaded. */
  async sizeOf(key: string): Promise<number | null> {
    try {
      const head = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return head.ContentLength ?? null;
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  /** The first bytes of an object, to check what it really is. */
  async readHead(key: string, bytes: number): Promise<Uint8Array> {
    const object = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Range: `bytes=0-${bytes - 1}`,
      }),
    );
    return object.Body ? object.Body.transformToByteArray() : new Uint8Array();
  }

  /**
   * A whole object, refused above `maxBytes` (indexing reads a paper's PDF,
   * task-20; uploads are already capped by fileRules).
   */
  async read(key: string, maxBytes: number): Promise<Uint8Array> {
    const object = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if ((object.ContentLength ?? 0) > maxBytes) {
      throw new Error(
        `Object ${key} is ${object.ContentLength} bytes, over the ${maxBytes} limit`,
      );
    }
    return object.Body ? object.Body.transformToByteArray() : new Uint8Array();
  }

  /** Deletes an object; deleting one that is already gone is not an error. */
  async delete(key: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    } catch (error) {
      if (!isNotFound(error)) throw error;
    }
  }
}
