// DSH rc.5 flattens native errors to text. Only recognize fixed diagnostic
// forms; never forward text or infer an HTTP code from a response body.
function localMessage(value) {
  return typeof value === 'string'
    ? value.replace(/^mcp-client\([A-Za-z0-9_-]+\): [a-z -]+: /i, '') : '';
}

export function connectionFailure(message, stage = 'connect') {
  if (message === 'probe aborted') return {reason:'aborted'};
  const text = localMessage(message).replace(/^SdkError: Version negotiation probe failed: fetch failed, cause: /, '');
  const status = /^SdkHttpError: Version negotiation failed: (?:the server requires authorization \(HTTP (401)\)|the server denied access \(HTTP (403)\)|the server answered the probe with HTTP ([45]\d{2}))$/.exec(text);
  if (status) return {reason:'http',status:Number(status[1] ?? status[2] ?? status[3])};
  if (text === 'InsufficientScopeError: Insufficient scope') return {reason:'scope'};
  if (text.startsWith('SdkError: Version negotiation probe failed: Unexpected content type: ')) return {reason:'content'};
  if (text === 'TypeError: fetch failed, cause: SocketError: other side closed') return {reason:'network'};
  // Everything following the prefix is controlled by the remote endpoint.
  if (/^SdkHttpError: Error POSTing to endpoint:/.test(text)) return {reason:'http',stage};
  if (/^(?:Error: )?(?:[\w.[\]-]+: credential "[A-Za-z_][A-Za-z0-9_]*" is not configured — store it through the credential seam or remove the \$\{credential:[A-Za-z_][A-Za-z0-9_]*\} template|MCP credential templates require a credentials provider)$/.test(text)) return {reason:'credentials'};
  if (/^(?:Error: )?(?:MCP operation timed out|mcp-client\([A-Za-z0-9_-]+\): startup timed out)$/.test(text)) return {reason:'timeout'};
  if (/^TypeError: fetch failed, cause: (?:self-signed certificate|self-signed certificate in certificate chain|unable to verify the first certificate|unable to get local issuer certificate|certificate has expired|Hostname\/IP does not match certificate's altnames: .+|(?:ERR_TLS_CERT_ALTNAME_INVALID|CERT_HAS_EXPIRED|DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT_IN_CHAIN|UNABLE_TO_VERIFY_LEAF_SIGNATURE))$/.test(text)) return {reason:'tls'};
  if (/^TypeError: fetch failed, cause: getaddrinfo (?:ENOTFOUND|EAI_AGAIN)(?: \S+)?$/.test(text)) return {reason:'dns'};
  if (/^TypeError: fetch failed(?:, cause: (?:connect (?:ECONNREFUSED|ECONNRESET|ENETUNREACH|EHOSTUNREACH)(?: \S+)?|(?:ECONNREFUSED|ECONNRESET|ENETUNREACH|EHOSTUNREACH)))?$/.test(text)) return {reason:'network'};
  if (/^TypeError: fetch failed, cause: ConnectTimeoutError: Connect Timeout Error\b/.test(text)) return {reason:'timeout'};
  return {reason:stage};
}

export function liveFailure(status) {
  if (status.state === 'waiting-credentials') return {reason:'credentials'};
  if (status.state === 'disabled') return {reason:'disabled'};
  if (status.state !== 'failed' && status.state !== 'reconnecting') return;
  if (status.reason === 'load') return {reason:'load'};
  if (status.reason === 'cleanup' || status.reason === 'unclosed-generation') return {reason:'cleanup'};
  return connectionFailure(status.lastError);
}

export function probeRefusal(error) {
  const message = error instanceof Error ? error.message : '';
  if (/^mcp-manager: configuration for "[A-Za-z0-9_-]+" is changing$/.test(message)) return {reason:'changing'};
  if (/^mcp-manager: cleanup for "[A-Za-z0-9_-]+" is incomplete; restart the Host$/.test(message)) return {reason:'cleanup'};
  if (message === 'MCP credential templates require a credentials provider') return {reason:'credentials'};
  return {reason:'unavailable'};
}
