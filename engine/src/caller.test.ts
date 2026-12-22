import type { CallerInput } from "@dfd/contract";
import { describe, expect, it } from "vitest";
import { checkCaller, normaliseNumber } from "./caller";
import { FORBIDDEN } from "./testing";
import { callerWords } from "./words";

const call = (extra: Partial<CallerInput>): CallerInput => ({
  claims: "bank",
  asked: ["nothing"],
  detailsMatch: "not_sure",
  ...extra,
});

describe("caller rules: likely_scam", () => {
  for (const item of ["otp", "cvv_or_pin", "card_number", "install_app"] as const) {
    it(`asked for ${item}`, () => {
      const r = checkCaller(call({ asked: [item] }));
      expect(r.answer).toBe("likely_scam");
      expect(r.reasons).toContain(callerWords.asked[item]);
    });
  }

  it("details do not match the user's own bank app", () => {
    const r = checkCaller(call({ detailsMatch: "no" }));
    expect(r.answer).toBe("likely_scam");
    expect(r.reasons).toContain(callerWords.detailsDoNotMatch);
  });

  it("lists every reason it found", () => {
    const r = checkCaller(call({ asked: ["otp", "install_app"], detailsMatch: "no" }));
    expect(r.reasons).toEqual([callerWords.asked.otp, callerWords.asked.install_app, callerWords.detailsDoNotMatch]);
  });
});

describe("caller rules: the 1600 warning", () => {
  it("warns when a caller claiming to be a bank uses a number not starting with 1600", () => {
    const r = checkCaller(call({ number: "+91 98765 43210" }));
    expect(r.reasons).toContain(callerWords.notBankNumber);
    expect(r.answer).toBe("cannot_confirm");
  });

  it("does not warn for a 1600 number, written any way", () => {
    for (const number of ["1600123456", "+91 1600 123 456", "01600-123-456"]) {
      expect(checkCaller(call({ number })).reasons).not.toContain(callerWords.notBankNumber);
    }
  });

  it("does not warn when there is no number", () => {
    expect(checkCaller(call({})).reasons).not.toContain(callerWords.notBankNumber);
  });

  it("does not warn when the caller does not claim to be a bank", () => {
    expect(checkCaller(call({ claims: "company", number: "9876543210" })).reasons).not.toContain(callerWords.notBankNumber);
  });
});

describe("caller rules: cannot_confirm", () => {
  it("says correct details prove nothing", () => {
    const r = checkCaller(call({ detailsMatch: "yes" }));
    expect(r.answer).toBe("cannot_confirm");
    expect(r.reasons[0]).toBe(callerWords.detailsMatchProveNothing);
  });

  it("says nothing proves who they are when the user is not sure", () => {
    expect(checkCaller(call({})).reasons[0]).toBe(callerWords.nothingProves);
  });

  it("adds warnings for money, links and staying on the call, without changing the answer", () => {
    const r = checkCaller(call({ asked: ["money", "open_link", "stay_on_call"] }));
    expect(r.answer).toBe("cannot_confirm");
    expect(r.reasons).toEqual([
      callerWords.nothingProves,
      callerWords.warnings.money,
      callerWords.warnings.open_link,
      callerWords.warnings.stay_on_call,
    ]);
  });

  it("warns that police do not arrest anyone over a call", () => {
    expect(checkCaller(call({ claims: "police_or_government" })).reasons).toContain(callerWords.police);
  });
});

describe("caller rules: always", () => {
  const cases: CallerInput[] = [
    call({ asked: ["otp"] }),
    call({ detailsMatch: "yes" }),
    call({ claims: "family_or_friend" }),
    call({ claims: "police_or_government", asked: ["money", "stay_on_call"], number: "9876543210" }),
  ];

  it("tells the user to hang up and call the number on their card", () => {
    for (const c of cases) expect(checkCaller(c).nextStep).toBe("Hang up and call the number printed on your card.");
  });

  it("never repeats the caller's number", () => {
    for (const c of cases) expect(JSON.stringify(checkCaller(c))).not.toContain("9876543210");
  });

  it("never calls a caller genuine or says spam", () => {
    for (const c of cases) expect(JSON.stringify(checkCaller(c))).not.toMatch(FORBIDDEN);
  });
});

describe("normaliseNumber", () => {
  it("keeps only the 10-digit number", () => {
    expect(normaliseNumber("+91 98765-43210")).toBe("9876543210");
    expect(normaliseNumber("09876543210")).toBe("9876543210");
    expect(normaliseNumber("1600 123 456")).toBe("1600123456");
  });
});
