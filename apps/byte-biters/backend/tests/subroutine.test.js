import { test, expect, describe } from "vitest";
import { backend } from "../backend.js";

function run(program){
    backend.reset();
    backend.loadAssembly(program);
    backend.run();
    return backend.getState();
}

describe("Subroutine Instructions", () => {
    // JSR / RTS
    test("JSR calls a subroutine and RTS returns", () => {
        const state = run(`
            JSR R5, subroutine
            MOV #0x1234, R0
            BR done

        subroutine:
            MOV #0xABCD, R1
            RTS R5

        done:
            MOV #0x5678, R2
        `);
        expect(parseInt(state.registers[0], 16)).toBe(0x1234);
        expect(parseInt(state.registers[1], 16)).toBe(0xABCD);
        expect(parseInt(state.registers[2], 16)).toBe(0x5678);
        expect(parseInt(state.registers[5], 16)).toBe(0);
        expect(parseInt(state.registers[6], 16)).toBe(0x1000);
    });

    test("JSR restores the previous value of its link register", () => {
        const state = run(`
            MOV #0xBEEF, R4
            JSR R4, subroutine
            MOV #0x1234, R0
            BR done

        subroutine:
            MOV #0xABCD, R1
            RTS R4

        done:
            MOV #0x5678, R2
        `);

        expect(parseInt(state.registers[0], 16)).toBe(0x1234);
        expect(parseInt(state.registers[1], 16)).toBe(0xABCD);
        expect(parseInt(state.registers[2], 16)).toBe(0x5678);
        expect(parseInt(state.registers[4], 16)).toBe(0xBEEF);
        expect(parseInt(state.registers[6], 16)).toBe(0x1000);
    });

    test("nested JSR and RTS calls return to the correct caller", () => {
        const state = run(`
            JSR R5, outer
            MOV #0x1111, R0
            BR done

        outer:
            MOV #0x2222, R1
            JSR R4, inner
            MOV #0x3333, R2
            RTS R5

        inner:
            MOV #0x4444, R3
            RTS R4

        done:
            HALT
        `);

        expect(parseInt(state.registers[0], 16)).toBe(0x1111);
        expect(parseInt(state.registers[1], 16)).toBe(0x2222);
        expect(parseInt(state.registers[2], 16)).toBe(0x3333);
        expect(parseInt(state.registers[3], 16)).toBe(0x4444);
        expect(parseInt(state.registers[4], 16)).toBe(0);
        expect(parseInt(state.registers[5], 16)).toBe(0);
        expect(parseInt(state.registers[6], 16)).toBe(0x1000);
    });
});