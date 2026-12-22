import { describe, expect, it } from "vitest";
import { checkCaller, isBankNumber } from "./caller";
import { callerNumberFromLink } from "./caller-link";
import { callerWords } from "./words";

/**
 * The hash CallPopup.checkIntent makes: "#n=" + Uri.encode(number). Android's Uri.encode leaves letters, digits and
 * _-!.~'()* as they are and encodes the rest as UTF-8, the same as encodeURIComponent.
 */
const popupHash = (number: string) => `#n=${encodeURIComponent(number)}`;

describe("callerNumberFromLink", () => {
  it("reads the numbers the pop-up sends, as the phone gave them", () => {
    for (const number of [
      "+919876543210",
      "9876543210",
      "09876543210",
      "00919876543210",
      "1600123456",
      "+91 98765 43210",
      "(080) 1234-5678",
      "+1 (555) 010-0199",
      "080.1234.5678",
      "112",
    ]) {
      expect(callerNumberFromLink(popupHash(number)), number).toBe(number);
    }
  });

  it("decodes the %2B the pop-up makes of a +", () => {
    expect(callerNumberFromLink("#n=%2B919876543210")).toBe("+919876543210");
  });

  it("keeps a + that was not encoded, which URLSearchParams would turn into a space", () => {
    expect(callerNumberFromLink("#n=+919876543210")).toBe("+919876543210");
  });

  it("takes the hash with or without #, or a whole link", () => {
    expect(callerNumberFromLink("n=%2B919876543210")).toBe("+919876543210");
    expect(callerNumberFromLink("https://dfd.example.test/caller#n=%2B919876543210")).toBe("+919876543210");
  });

  it("finds n among other parts of the hash", () => {
    expect(callerNumberFromLink("#lang=te&n=9876543210")).toBe("9876543210");
  });

  it("trims spaces around the number", () => {
    expect(callerNumberFromLink("#n=%20%2B919876543210%20")).toBe("+919876543210");
  });

  it("gives null when the caller hid their number or there is no number", () => {
    for (const hash of ["#n=", "#n", "", "#", "#x=9876543210", "n=%20%20", "?n=9876543210"]) {
      expect(callerNumberFromLink(hash), hash).toBeNull();
    }
  });

  it("gives null for anything that is not a phone number", () => {
    for (const number of [
      "Private",
      "Unknown",
      "-1", // Android's own code for an unknown caller
      "-2", // and for a hidden one
      "*123#", // a service code
      "9876543210,1234", // dialling pause
      "9876543210;ext=12",
      "91+9876543210",
      "++919876543210",
      "+",
      "()",
      "9876543210-",
      "-9876543210",
      "98765\n43210",
      "98765\t43210",
      "<script>alert(1)</script>",
      "javascript:alert(1)",
      "९८७६५४३२१०", // Devanagari digits: not what a phone gives, and the 1600 rule reads 0 to 9 only
      "tel:+919876543210",
    ]) {
      expect(callerNumberFromLink(popupHash(number)), number).toBeNull();
    }
  });

  it("gives null for too few or too many digits", () => {
    expect(callerNumberFromLink(popupHash("12"))).toBeNull();
    expect(callerNumberFromLink(popupHash("123"))).toBe("123");
    expect(callerNumberFromLink(popupHash("+123456789012345"))).toBe("+123456789012345"); // 15 digits
    expect(callerNumberFromLink(popupHash("+1234567890123456"))).toBeNull(); // 16
    expect(callerNumberFromLink(popupHash("00123456789012345"))).toBe("00123456789012345"); // 00 is not counted
    expect(callerNumberFromLink(popupHash("1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7"))).toBeNull(); // over 32 characters
  });

  it("gives null for broken %-encoding instead of throwing", () => {
    for (const hash of ["#n=%", "#n=%E0%A4", "#n=%ZZ123"]) expect(callerNumberFromLink(hash), hash).toBeNull();
  });

  it("gives null when the hash holds two numbers", () => {
    expect(callerNumberFromLink("#n=9876543210&n=1600123456")).toBeNull();
  });

  it("gives checkCaller a number the 1600 rule reads the same way as the pop-up", () => {
    // The pop-up calls this range "kept for banks" (Prefs.isBankRange). The page must agree once the link is read.
    for (const number of ["1600123456", "+911600123456", "01600123456", "+91 16001 23456"]) {
      expect(isBankNumber(callerNumberFromLink(popupHash(number)) as string), number).toBe(true);
    }
    const number = callerNumberFromLink(popupHash("+919876543210")) ?? undefined;
    const result = checkCaller({ number, claims: "bank", asked: ["nothing"], detailsMatch: "not_sure" });
    expect(result.answer).toBe("cannot_confirm");
    expect(result.reasons).toContain(callerWords.notBankNumber);
  });
});
