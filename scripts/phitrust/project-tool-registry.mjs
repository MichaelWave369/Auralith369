import {PROFILE} from './verify-universal.mjs';

// Trusted, already materialized descriptor snapshots only. Never calls execute,
// connects to a server, discovers tools, imports a provider, or fills missing hints.
export function projectToolRegistry(source, descriptors) {
  if(!['webmcp','native-tool','mcp-server'].includes(source.kind)||!Array.isArray(descriptors))
    throw Error('Expected tool snapshot and supported source kind');
  return JSON.stringify({profile:PROFILE,source:{id:source.id,kind:source.kind,revision:source.revision},
    capabilities: descriptors.map(d=>({id:d.name,description:d.description,inputSchema:d.inputSchema,
      outputSchema:d.outputSchema??null,annotations:d.annotations,
      binding:source.kind==='mcp-server'?{server:source.id,tool:d.name}:{tool:d.name}}))});
}
