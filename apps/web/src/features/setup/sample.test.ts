import { guardProtocol } from "@app/core/guard";
import { splitProtocol } from "@app/core/parse";
import { suggestScale } from "@app/core/scale";
import { describe, expect, it } from "vitest";
import { idleView } from "../../glasses/view";
import { PCR_PROTOCOL, plantSlip, SAMPLE_PROTOCOL, sampleRequest } from "./sample";

describe("sample protocol", () => {
  it("passes the guard on every step, so ?sample=run can start it", () => {
    const steps = guardProtocol(splitProtocol(SAMPLE_PROTOCOL.text), SAMPLE_PROTOCOL.text);
    expect(steps).toHaveLength(10);
    expect(steps.filter((s) => s.status !== "ok")).toEqual([]);
    expect(steps.some((s) => s.timers.length > 0)).toBe(true);
  });

  it("PCR setup passes the guard and suggests one mix and per-tube steps", () => {
    const steps = guardProtocol(splitProtocol(PCR_PROTOCOL.text), PCR_PROTOCOL.text);
    expect(steps.filter((s) => s.status !== "ok")).toEqual([]);
    expect(steps.map(suggestScale)).toEqual(["once", "mix", "each", "each", "once", "once"]);
  });

  it("the guard demo blocks exactly the planted slip", () => {
    const clean = guardProtocol(splitProtocol(SAMPLE_PROTOCOL.text), SAMPLE_PROTOCOL.text);
    const demo = plantSlip(clean, SAMPLE_PROTOCOL.text);
    const blocked = demo.filter((s) => s.status === "blocked");
    expect(blocked).toHaveLength(1);
    expect(blocked[0]?.text).toContain("25 µL");
    expect(demo.filter((s) => s.status === "ok")).toHaveLength(9);
    expect(sampleRequest("?sample=guard")?.open).toBe("guard");
  });

  it("reads the URL request", () => {
    expect(sampleRequest("")).toBeNull();
    expect(sampleRequest("?sample")?.open).toBe("load");
    expect(sampleRequest("?sample=1")?.open).toBe("load");
    expect(sampleRequest("?sample=run")).toMatchObject({
      open: "run",
      samples: 1,
      protocol: SAMPLE_PROTOCOL,
    });
    expect(sampleRequest("?sample=pcr-run&n=8")).toMatchObject({
      open: "run",
      samples: 8,
      protocol: PCR_PROTOCOL,
    });
    expect(sampleRequest("?sample=pcr&n=500")?.samples).toBe(96);
    expect(sampleRequest("?sample=run&n=x")?.samples).toBe(1);
  });

  it("names the protocol on the review lens", () => {
    expect(idleView("review", "Plasmid miniprep").header).toBe("REVIEW  Plasmid miniprep");
    expect(idleView("setup").body).toContain("Load a protocol");
  });
});
