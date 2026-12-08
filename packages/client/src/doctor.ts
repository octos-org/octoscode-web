import { isRecord } from "./rpc.ts";

/** `server/doctor/run` (feature `server.doctor.v1`, octos#4082). */
export const SERVER_DOCTOR_RUN = "server/doctor/run";

export interface DoctorCheck {
  readonly category: string;
  readonly name: string;
  readonly status: "pass" | "warn" | "fail";
  readonly detail: string;
  readonly fix: string | null;
}

export interface DoctorReport {
  readonly checks: readonly DoctorCheck[];
  readonly version: string;
}

export function parseDoctorReport(value: unknown): DoctorReport | null {
  if (!isRecord(value) || !Array.isArray(value.checks)) return null;
  const checks: DoctorCheck[] = [];
  for (const item of value.checks) {
    if (!isRecord(item)) return null;
    const status = item.status;
    if (
      typeof item.name !== "string" ||
      (status !== "pass" && status !== "warn" && status !== "fail")
    )
      return null;
    checks.push({
      category: typeof item.category === "string" ? item.category : "",
      name: item.name,
      status,
      detail: typeof item.detail === "string" ? item.detail : "",
      fix: typeof item.fix === "string" && item.fix ? item.fix : null,
    });
  }
  return {
    checks,
    version: typeof value.version === "string" ? value.version : "",
  };
}
