// Launches the SAFU MCP server over stdio (like Claude/Cursor would) and calls each tool.
// Usage: SAFU_API_URL=http://localhost:8787 npx tsx scripts/smoke.ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const transport = new StdioClientTransport({
  command: "npx",
  args: ["tsx", "src/index.ts"],
  env: { ...process.env, SAFU_API_URL: process.env.SAFU_API_URL ?? "http://localhost:8787" } as Record<string, string>,
});
const client = new Client({ name: "safu-smoke", version: "0.0.0" });
await client.connect(transport);

console.log("instructions:", client.getInstructions());
const { tools } = await client.listTools();
console.log("tools:", tools.map((t) => t.name).join(", "));

const text = (r: any) => r.content.map((c: any) => c.text).join("\n");

console.log("\n--- safu_check_token (FLOKI, with agent)");
console.log(
  text(
    await client.callTool({
      name: "safu_check_token",
      arguments: { token: "0xfb5B838b6cfEEdC2873aB27866079AC55363D37E", agent: "0x8894E0a0c962CB723c1976a4421c95949bE2D4E3" },
    }),
  ),
);

console.log("\n--- safu_check_token (BABYDOGE, owner max tax 3%)");
console.log(text(await client.callTool({ name: "safu_check_token", arguments: { token: "0xc748673057861a797275CD8A068AbB95A902e8de", maxTaxPct: 3 } })));

console.log("\n--- safu_check_token (bad input)");
const bad = await client.callTool({ name: "safu_check_token", arguments: { token: "USDT" } });
console.log("isError:", bad.isError, "|", text(bad).slice(0, 160));

console.log("\n--- safu_get_reputation");
console.log(text(await client.callTool({ name: "safu_get_reputation", arguments: { agent: "0x8894E0a0c962CB723c1976a4421c95949bE2D4E3" } })));

await client.close();
