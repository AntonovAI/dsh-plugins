import { randomBytes } from 'node:crypto';
import { McpIssue } from './grants.js';

export const credentialTemplate = ref => `\${credential:${ref}}`;
export const bearerRef = header => typeof header === 'string'
  ? /^Bearer \$\{credential:([A-Za-z_][A-Za-z0-9_]*)\}$/i.exec(header)?.[1] : undefined;

export function createMcpCredentials({credentials, grants}) {
  const owner = ref => ref && grants.refOwner?.(ref);
  return {
    owner,
    async store(value, binding) {
      if (!credentials || !grants.rememberRef) throw new McpIssue('mcp-token-unavailable',503);
      const ref = `WORKSPACES_PLUS_MCP_${randomBytes(16).toString('hex')}`;
      try {
        if ((await credentials.describe(ref)).configured || owner(ref)) throw new Error('Credential collision');
        await grants.rememberRef(ref,binding);
        await credentials.set(ref,value);
        return ref;
      } catch { throw new McpIssue('mcp-token-save-failed',503); }
    },
    async reveal(ref) {
      if (!credentials || !owner(ref)) throw new McpIssue('mcp-token-unavailable',404);
      const resolved = await credentials.resolve(ref);
      if (resolved?.source !== 'file' || !resolved.value) throw new McpIssue('mcp-token-unavailable',404);
      return resolved.value;
    },
    async remove(ref) {
      if (!credentials || !owner(ref)) return;
      await credentials.unset(ref);
      await grants.forgetRef(ref);
    },
  };
}
