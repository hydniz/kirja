/** Turns what a person types into an origin such as "https://kirja.example.com". */
export function parseServerAddress(input: string): string | null {
  const text = input.trim();
  if (text === '' || /\s/.test(text)) return null;
  const match = /^(?:(https?):\/\/)?([^/?#@]+)(?:[/?#].*)?$/i.exec(text);
  if (!match || (text.includes('://') && !match[1])) return null;
  const host = match[2]!.toLowerCase();
  if (!/^(\[[0-9a-f:]+\]|[a-z0-9]([a-z0-9.-]*[a-z0-9])?)(:\d{1,5})?$/.test(host)) return null;
  // Without a scheme, addresses at home usually have no certificate and others do.
  const scheme = match[1]?.toLowerCase() ?? (isPrivateHost(hostName(host)) ? 'http' : 'https');
  return `${scheme}://${host}`;
}

/** Whether passwords would travel unprotected over the internet. */
export function isUnprotectedAddress(origin: string): boolean {
  const match = /^http:\/\/(.+)$/.exec(origin);
  return match !== null && !isPrivateHost(hostName(match[1]!));
}

const hostName = (host: string) => host.replace(/:\d+$/, '').replace(/^\[|\]$/g, '');

function isPrivateHost(host: string): boolean {
  if (host.includes(':')) return host === '::1' || /^(f[cd]|fe[89ab])/.test(host);
  const octets = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(host);
  if (octets) {
    const [a, b] = [Number(octets[1]), Number(octets[2])];
    return (
      a === 10 ||
      a === 127 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      // Shared address space, used by mesh VPNs.
      (a === 100 && b >= 64 && b <= 127)
    );
  }
  return !host.includes('.') || /\.(local|localhost|lan|internal|home\.arpa)$/.test(host);
}
