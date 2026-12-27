import { spawnSync as nodeSpawnSync } from "node:child_process";
import { lstat, realpath } from "node:fs/promises";
import { isAbsolute } from "node:path";

const DIGEST_IMAGE = /^[a-z0-9][a-z0-9./:_-]*@sha256:[a-f0-9]{64}$/i;
const SAFE_WORKSPACE = /^[^,:\r\n\0]+$/;
const MAX_OUTPUT_BYTES = 1024 * 1024;

function boundedInteger(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error("Invalid " + label);
  return value;
}

export function buildSandboxArgs({ image, workspacePath, memoryMb = 512, cpuCount = 1, pidsLimit = 64, timeoutMs = 120000 }) {
  if (typeof image !== "string" || !DIGEST_IMAGE.test(image)) throw new Error("Sandbox image must be pinned by sha256 digest");
  if (typeof workspacePath !== "string" || !isAbsolute(workspacePath) || !SAFE_WORKSPACE.test(workspacePath)) {
    throw new Error("Workspace path must be absolute and contain no Docker mount delimiters");
  }
  boundedInteger(memoryMb, 128, 4096, "memory limit");
  boundedInteger(cpuCount, 1, 4, "CPU limit");
  boundedInteger(pidsLimit, 16, 256, "PID limit");
  boundedInteger(timeoutMs, 1000, 600000, "execution timeout");

  return [
    "run", "--rm", "--pull=never",
    "--network=none",
    "--read-only",
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges:true",
    "--pids-limit=" + pidsLimit,
    "--memory=" + memoryMb + "m",
    "--cpus=" + cpuCount,
    "--user=65532:65532",
    "--tmpfs=/tmp:rw,noexec,nosuid,nodev,size=64m",
    "--mount", "type=bind,src=" + workspacePath + ",dst=/workspace,rw",
    "--workdir=/workspace",
    "--env=HOME=/tmp",
    "--env=PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    image,
    "node", "--test"
  ];
}

/**
 * Runs the fixed Node test-discovery command in a digest-pinned local Docker
 * image. No caller-supplied command, shell, environment, or network is allowed.
 * Docker daemon access is a privileged host capability and must be separately
 * provisioned by an operator.
 */
export function createDockerSandboxRunner({
  image,
  memoryMb = 512,
  cpuCount = 1,
  pidsLimit = 64,
  timeoutMs = 120000,
  spawnSync = nodeSpawnSync
}) {
  buildSandboxArgs({ image, workspacePath: "/workspace", memoryMb, cpuCount, pidsLimit, timeoutMs });
  if (typeof spawnSync !== "function") throw new Error("spawnSync adapter must be a function");

  return async function runTests({ workspacePath }) {
    if (typeof workspacePath !== "string" || !isAbsolute(workspacePath) || !SAFE_WORKSPACE.test(workspacePath)) {
      throw new Error("A valid absolute workspace path is required");
    }
    const infoBefore = await lstat(workspacePath);
    if (!infoBefore.isDirectory() || infoBefore.isSymbolicLink()) throw new Error("Workspace must be a real directory");
    const canonical = await realpath(workspacePath);
    const infoAfter = await lstat(canonical);
    if (!infoAfter.isDirectory() || infoAfter.isSymbolicLink()) throw new Error("Workspace must resolve to a real directory");

    const args = buildSandboxArgs({ image, workspacePath: canonical, memoryMb, cpuCount, pidsLimit, timeoutMs });
    const result = spawnSync("docker", args, {
      cwd: canonical,
      shell: false,
      windowsHide: true,
      encoding: "utf8",
      timeout: timeoutMs,
      maxBuffer: MAX_OUTPUT_BYTES,
      env: {
        PATH: process.env.PATH ?? "",
        SYSTEMROOT: process.env.SYSTEMROOT ?? "",
        WINDIR: process.env.WINDIR ?? ""
      }
    });
    if (result.error) {
      return {
        passed: false,
        status: result.error.code === "ETIMEDOUT" ? "TIMEOUT" : "BLOCKED",
        exitCode: null,
        stdout: "",
        stderr: String(result.error.message ?? "Docker invocation failed").slice(0, 4000),
        sandbox: "docker-no-network-readonly-rootfs"
      };
    }
    const stdout = String(result.stdout ?? "").slice(0, MAX_OUTPUT_BYTES);
    const stderr = String(result.stderr ?? "").slice(0, MAX_OUTPUT_BYTES);
    return {
      passed: result.status === 0,
      status: result.status === 0 ? "PASSED" : result.status === null ? "BLOCKED" : "FAILED",
      exitCode: Number.isInteger(result.status) ? result.status : null,
      stdout,
      stderr,
      sandbox: "docker-no-network-readonly-rootfs",
      limits: { memoryMb, cpuCount, pidsLimit, timeoutMs, network: "none", rootFilesystem: "read-only", workspaceMount: "read-write" }
    };
  };
}
