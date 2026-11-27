import { guardProtocol } from "@app/core/guard";
import { splitProtocol } from "@app/core/parse";
import { describe, expect, it } from "vitest";
import { idleView } from "../../glasses/view";
import { SAMPLE_PROTOCOL, sampleRequest } from "./sample";

describe("sample protocol", () => {
  it("passes the guard on every step, so ?sample=run can start it", () => {
    const steps = guardProtocol(splitProtocol(SAMPLE_PROTOCOL.text), SAMPLE_PROTOCOL.text);
    expect(steps).toHaveLength(10);
    expect(steps.filter((s) => s.status !== "ok")).toEqual([]);
    expect(steps.some((s) => s.timers.length > 0)).toBe(true);
  });

  it("reads the URL request", () => {
    expect(sampleRequest("")).toBeNull();
    expect(sampleRequest("?sample")).toBe("load");
    expect(sampleRequest("?sample=1")).toBe("load");
    expect(sampleRequest("?sample=run")).toBe("run");
  });

  it("names the protocol on the review lens", () => {
    expect(idleView("review", "Plasmid miniprep").header).toBe("REVIEW  Plasmid miniprep");
    expect(idleView("setup").body).toContain("Load a protocol");
  });
});
