import type { EditorActor, ToolInputs, ToolName, ToolOutputs, ToolServices } from '../contracts/mods.js';
export async function executeTool<K extends ToolName>(services: ToolServices, name: K, input: ToolInputs[K], actor: EditorActor): Promise<ToolOutputs[K]> {
 const handler = services[name] as unknown as (input: ToolInputs[K], actor: EditorActor) => Promise<ToolOutputs[K]>;
 return handler(input, actor);
}
