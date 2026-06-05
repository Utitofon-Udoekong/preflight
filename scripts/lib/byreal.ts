import { execFile } from "child_process";
import { promisify } from "util";
import type { ClmmAction, PerpAction } from "./rules.js";

const execFileAsync = promisify(execFile);

export interface ByrealExecutionResult {
  simulated: boolean;
  clmmTx?: string;
  perpTx?: string;
  logs: string[];
}

function isDryRun(): boolean {
  return process.env.DRY_RUN === "true" || process.env.DRY_RUN === "1";
}

async function runCommand(
  command: string,
  args: string[],
  label: string
): Promise<{ ok: boolean; output: string }> {
  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      timeout: 120_000,
      env: process.env,
    });
    return { ok: true, output: [stdout, stderr].filter(Boolean).join("\n") };
  } catch (e: unknown) {
    const err = e as { message?: string; stdout?: string; stderr?: string };
    const output = [err.stdout, err.stderr, err.message].filter(Boolean).join("\n");
    console.warn(`[Byreal] ${label} failed:`, output);
    return { ok: false, output };
  }
}

export async function executeByrealActions(
  clmm: ClmmAction,
  perp: PerpAction
): Promise<ByrealExecutionResult> {
  const logs: string[] = [];
  const dryRun = isDryRun();
  const skillsBin = process.env.BYREAL_SKILLS_BIN || "byreal-skills";
  const perpsBin = process.env.BYREAL_PERPS_CLI || "byreal-perps";

  if (dryRun) {
    if (clmm.action === "ADD") {
      logs.push(
        `[DRY_RUN] ${skillsBin} mint-clmm --pool mETH-USDY --ticks ${clmm.tick_lower},${clmm.tick_upper} --amount-usd ${clmm.amount_usd}`
      );
    } else if (clmm.action === "REMOVE") {
      logs.push(`[DRY_RUN] ${skillsBin} burn-clmm --pool mETH-USDY --all`);
    } else {
      logs.push(`[DRY_RUN] ${skillsBin} maintain-clmm --pool mETH-USDY`);
    }

    if (perp.action === "OPEN") {
      logs.push(
        `[DRY_RUN] ${perpsBin} open-position --symbol ETH-USD --side short --size ${perp.size_usd} --leverage ${perp.leverage}`
      );
    } else if (perp.action === "CLOSE") {
      logs.push(`[DRY_RUN] ${perpsBin} close-position --symbol ETH-USD`);
    } else {
      logs.push(`[DRY_RUN] ${perpsBin} hold-position --symbol ETH-USD`);
    }

    return { simulated: true, logs };
  }

  let clmmTx: string | undefined;
  let perpTx: string | undefined;

  if (clmm.action === "ADD" && process.env.BYREAL_SKILLS_BIN) {
    const res = await runCommand(
      skillsBin,
      [
        "swap",
        "--pool",
        "mETH-USDY",
        "--amount-usd",
        String(Math.floor(clmm.amount_usd)),
        "--slippage",
        "0.5",
      ],
      "CLMM swap"
    );
    logs.push(res.output);
    if (res.ok) clmmTx = extractTxHash(res.output);
  } else if (clmm.action === "REMOVE" && process.env.BYREAL_SKILLS_BIN) {
    const res = await runCommand(skillsBin, ["burn-clmm", "--pool", "mETH-USDY", "--all"], "CLMM burn");
    logs.push(res.output);
    if (res.ok) clmmTx = extractTxHash(res.output);
  } else {
    logs.push(`[Byreal Skills] CLMM action ${clmm.action} (no BIN configured — log only)`);
  }

  if (perp.action === "OPEN" && process.env.BYREAL_PERPS_CLI) {
    const res = await runCommand(
      perpsBin,
      [
        "open-position",
        "--symbol",
        "ETH-USD",
        "--side",
        "short",
        "--size",
        String(perp.size_usd),
        "--leverage",
        String(perp.leverage),
      ],
      "Perps open"
    );
    logs.push(res.output);
    if (res.ok) perpTx = extractTxHash(res.output);
  } else if (perp.action === "CLOSE" && process.env.BYREAL_PERPS_CLI) {
    const res = await runCommand(perpsBin, ["close-position", "--symbol", "ETH-USD"], "Perps close");
    logs.push(res.output);
    if (res.ok) perpTx = extractTxHash(res.output);
  } else {
    logs.push(`[Byreal Perps] action ${perp.action} (no CLI configured — log only)`);
  }

  return { simulated: false, clmmTx, perpTx, logs };
}

function extractTxHash(output: string): string | undefined {
  const match = output.match(/0x[a-fA-F0-9]{64}/);
  return match?.[0];
}
