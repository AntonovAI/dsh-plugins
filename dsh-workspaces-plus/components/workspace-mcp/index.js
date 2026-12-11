import { openMcpGrants } from './grants.js';
import { createMcpOperations, MCP_API, mcpHttp } from './api.js';
import { installMcpRuntime } from './runtime.js';

export const name = 'workspaces-plus-mcp';
export const inject = ['connection','webServer','workspaceRegistry','storageDomain','settings','mcpManager','agents','tools','systemPrompt'];

export async function apply(ctx) {
  const registry = ctx.workspaceRegistry;
  const warn = message => ctx.logger.warn(message);
  const grants = await openMcpGrants({registry,storageDomain:ctx.storageDomain});
  let runtime, operations, unroute;
  const close = async () => {
    try { await unroute?.(); }
    finally {
      try { await operations?.close(); }
      finally { try { await runtime?.close(); } finally { await grants.close(); } }
    }
  };
  try {
    operations = createMcpOperations({registry,grants,settings:ctx.settings,mcpManager:ctx.mcpManager,
      credentials:ctx.get('credentials'),warn,refresh:()=>runtime?.refresh()});
    runtime = installMcpRuntime(ctx,{registry,grants:{read:operations.readGrants},
      getManagedNames:operations.getManagedNames,rootOf:agent=>ctx.get('subagents')?.rootOf(agent)});
    unroute = ctx.webServer.register({kind:'exact',path:MCP_API,
      handler:mcpHttp({admit:req=>ctx.connection.admit(req),operations,warn})});
    ctx.effect(() => close, 'workspaces-plus-mcp: routes, policy and storage');
  } catch (error) { await close(); throw error; }
}
