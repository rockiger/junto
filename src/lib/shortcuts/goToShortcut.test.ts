import { describe, expect, it } from "bun:test";
import { stepGoSequence } from "./goToShortcut";

describe("g navigation sequence", () => {
	it("maps the four destinations and leaves other keys alone", () => {
		expect(stepGoSequence(false, { key: "g" })).toEqual({
			pending: true,
			route: null,
			handled: true,
		});
		expect(stepGoSequence(true, { key: "h" }).route).toBe("/home");
		expect(stepGoSequence(true, { key: "s" }).route).toBe("/starred");
		expect(stepGoSequence(true, { key: "a" }).route).toBe("/archive");
		expect(stepGoSequence(true, { key: "m" }).route).toBe("/shared-with-me");

		expect(stepGoSequence(true, { key: "e" })).toEqual({
			pending: false,
			route: null,
			handled: false,
		});
	});

	it("restarts on a second g and ignores the sequence before g", () => {
		expect(stepGoSequence(true, { key: "g" }).pending).toBe(true);
		expect(stepGoSequence(false, { key: "h" }).handled).toBe(false);
		expect(stepGoSequence(true, { key: "g", ctrlKey: true }).handled).toBe(
			false,
		);
	});
});
