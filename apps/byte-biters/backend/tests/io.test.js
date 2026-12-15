import { test, expect, describe } from "vitest";
import { backend } from "../backend.js";

// document tests input and output instructions

describe("Input and output instructions", () => {
    test("execution waits for input and resumes after a value is provided", () => {
        backend.reset();
        backend.loadAssembly(`
            INPUT R0
            OUTPUT R0
            HALT
        `);

        const waitingState = backend.run();

        expect(waitingState.waitingForInput).toBe(true);
        expect(waitingState.halted).toBe(false);

        backend.setInput(0x1234);
        const finishedState = backend.run();

        expect(finishedState.waitingForInput).toBe(false);
        expect(finishedState.output).toEqual([0x1234]);
        expect(finishedState.halted).toBe(true);
    });

    test("INPUT writes the configured value to a register", () => {
        backend.reset();
        backend.loadAssembly(`
            INPUT R0
            HALT
        `);
        backend.setInput(0x1234);

        const state = backend.run();

        expect(parseInt(state.registers[0], 16)).toBe(0x1234);
        expect(state.input).toBe(0x1234);
    });

    test("OUTPUT captures the destination value", () => {
        backend.reset();
        backend.loadAssembly(`
            MOV #0xBEEF, R0
            OUTPUT R0
            HALT
        `);

        const state = backend.run();

        expect(state.output).toEqual([0xBEEF]);
    });

    test("backStep removes output produced by the reverted instruction", () => {
        backend.reset();
        backend.loadAssembly(`
            MOV #7, R0
            OUTPUT R0
            HALT
        `);

        backend.step();
        backend.step();
        expect(backend.getState().output).toEqual([7]);

        backend.backStep();

        expect(backend.getState().output).toEqual([]);
    });
});