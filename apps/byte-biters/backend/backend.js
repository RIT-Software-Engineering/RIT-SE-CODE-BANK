import { assembleWithSourceMap } from "../assembler/index.js";
import { CPU } from "./cpu.js";

const cpu = new CPU();
let instructionLinesByAddress = new Map();

/**
 * Backend interface for the frontend. Provides higher-level operations
 * and exposes the current cpu state.
 */
export const backend = {
    /**
     * Assembles the provided source code, loads it into the cpu,
     * and returns the initial state
     * @param {string} text The raw code taken from the code editor
     * @return {object} The initial state
     */
    loadAssembly(text) {
        const {words, instructionLines} = assembleWithSourceMap(text);
        // resets the program
        cpu.reset();
        cpu.loadProgram(words);
        instructionLinesByAddress = new Map(
            instructionLines.map(({address, lineNumber}) => [address, lineNumber])
        );
        return this.getState();
    },

    /**
     * Executes a single CPU instruction and returns the updated state.
     */
    step() {
        cpu.step();
        return this.getState();
    },
    /** 
     * Sets the input for the CPU and returns the updated state.
     * @param {string} value The input value
     * @return {object} The updated state
     */
    setInput(value) {
        cpu.setInput(value);
        return this.getState();
    },

    /**
     * Reverts the CPU to the previous state (if available) and returns the result.
     */
    backStep() {
        cpu.backStep();
        return this.getState();
    },

    /**
     * Runs instructions until the CPU halts, then returns the final state.
     */
    run() {
        while(!cpu.halted){
                if (cpu.getWaitingForInput()) {
                    break;
                }
            cpu.step();
        }
        return this.getState();
    },

    /**
     * Resets the CPU to its initial state and returns the cleared state.
     */
    reset() {
        cpu.reset();
        return this.getState();
    },

    /**
     * Returns the current CPU state in a format suitable for the frontend.
     */
    getState() {
        const registers = cpu.getRegisters();
        return {
            registers,
            currentLine: instructionLinesByAddress.get(parseInt(registers[7], 16)) ?? null,
            flags: cpu.getFlags(),
            memory: cpu.getMemory(),
            canBackStep: cpu.getPastState().length > 0,
            isAssembled: cpu.getAssembledState(),
            halted: cpu.getHaltedState(),
            waitingForInput: cpu.getWaitingForInput(),
            input: cpu.getInput(),
            output: cpu.getOutput()
        }
    }
}