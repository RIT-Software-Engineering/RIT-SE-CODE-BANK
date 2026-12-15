import { test, expect } from "vitest";
import { backend } from "../backend.js";
/**
 * This file tests the currentLine property of the CPU state. This file is currently testing to make sure that 
 * the green dot in the code editor once you click assemble is on the correct line and that it moves correctly 
 * when you click nextstep and backstep.
 */

test("tracks the current source line through stepping and backstepping", () => {
    const initial = backend.loadAssembly("MOV #1, R0\n\nINC R0\nHALT");

    expect(initial.currentLine).toBe(1);
    expect(backend.step().currentLine).toBe(3);
    expect(backend.backStep().currentLine).toBe(1);
});

test("moves the marker through a simple program", () => {
    const initial = backend.loadAssembly("MOV #1, R0\nINC R0\nHALT");

    expect(initial.currentLine).toBe(1);
    expect(backend.step().currentLine).toBe(2);
    expect(backend.step().currentLine).toBe(3);
    expect(backend.step().currentLine).toBeNull();
});

test("handles programs with empty lines", () => {
    const initial = backend.loadAssembly("MOV #1, R0\n\nINC R0\n\nHALT");

    expect(initial.currentLine).toBe(1);
    expect(backend.step().currentLine).toBe(3);
    expect(backend.step().currentLine).toBe(5);
    expect(backend.step().currentLine).toBeNull();
});

test("updates registers and source marker through JSR and RTS", () => {
    const initial = backend.loadAssembly("JSR R5, addfive\nHALT\n\naddfive:\nMOV #5, R0\nRTS R5");
    expect(initial.currentLine).toBe(1);

    const jsrState = backend.step();
    expect(parseInt(jsrState.registers[5], 16)).toBe(0x84);
    expect(parseInt(jsrState.registers[6], 16)).toBe(0xFFE);
    expect(jsrState.currentLine).toBe(5);

    const movState = backend.step();
    expect(parseInt(movState.registers[0], 16)).toBe(5);
    expect(movState.currentLine).toBe(6);

    const rtsState = backend.step();
    expect(parseInt(rtsState.registers[5], 16)).toBe(0);
    expect(parseInt(rtsState.registers[6], 16)).toBe(0x1000);
    expect(parseInt(rtsState.registers[7], 16)).toBe(0x84);
    expect(rtsState.currentLine).toBe(2);

    const haltState = backend.step();
    expect(haltState.halted).toBe(true);
});