import { isIPv4, isIPv6 } from 'node:net';

/**
 * The key a rate limit counts a client under: the IPv4 address, or the /64
 * network of an IPv6 one. One home or phone gets a whole /64 and can pick a
 * new address in it for every request, so counting single IPv6 addresses
 * would not limit anyone.
 */
export function clientKey(ip: string | undefined): string {
  if (!ip) return 'unknown';
  // IPv4 as Node reports it on an IPv6 socket: ::ffff:1.2.3.4
  const mapped = ip.toLowerCase().startsWith('::ffff:') ? ip.slice(7) : ip;
  if (isIPv4(mapped)) return mapped;
  if (!isIPv6(ip)) return ip;
  return `${ipv6Groups(ip).slice(0, 4).join(':')}::/64`;
}

/** The eight groups of an IPv6 address, `::` expanded, without leading zeros. */
function ipv6Groups(ip: string): string[] {
  const address = ip.split('%')[0] ?? ip; // drop a zone such as %eth0
  const [head, tail] = address.split('::');
  const part = (s: string | undefined) => (s ? s.split(':') : []);
  // An IPv4 tail (64:ff9b::1.2.3.4) fills two groups
  const width = (groups: string[]) =>
    groups.reduce((n, g) => n + (g.includes('.') ? 2 : 1), 0);
  const groups =
    tail === undefined
      ? part(head)
      : [
          ...part(head),
          ...Array<string>(8 - width(part(head)) - width(part(tail))).fill('0'),
          ...part(tail),
        ];
  return groups.map((g) =>
    g.includes('.') ? g : parseInt(g, 16).toString(16),
  );
}
