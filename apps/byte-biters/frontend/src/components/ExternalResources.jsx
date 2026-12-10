import { useState } from "react";
import Button from "./Button";

/** 
 * Grouped the supported instructions by operand format for the reference table. This should be updated if you add any new instruction.
 * The layout of each instruction groups is the same order as the opcodes.js file.
 */

const instructionGroups = [
    {
        name: "Branch Instructions",
        description: "The examples below use the word target which is a placeholder for a label. Branches jump to the line when their condition is met.",
        instructions: [
            { name: "BEQ", description: "Branches if the zero flag is set", example: "BEQ target" },
            { name: "BGE", description: "Branches if the previous signed comparison was greater than or equal", example: "BGE target" },
            { name: "BGT", description: "Branches if the previous signed comparison was greater than", example: "BGT target" },
            { name: "BLE", description: "Branches if the previous signed comparison was less than or equal", example: "BLE target" },
            { name: "BLT", description: "Branches if the previous signed comparison was less than", example: "BLT target" },
            { name: "BNE", description: "Branches if the zero flag is clear", example: "BNE target" },
            { name: "BR", description: "Always branches to the target", example: "BR target" },
        ],
    },
    {
        name: "Two-Operand Instructions",
        description: "These instructions take two operands, a source and a destination.",
        instructions: [
            { name: "BIC", description: "Clears destination bits selected by the source", example: "BIC R0, R1" },
            { name: "BIS", description: "Sets destination bits selected by the source", example: "BIS R0, R1" },
            { name: "BIT", description: "Tests the bits shared by the source and destination", example: "BIT R0, R1" },
            { name: "ADD", description: "Adds the source value to the destination", example: "ADD R0, R1" },
            { name: "CMP", description: "Compares two values and updates the condition flags", example: "CMP R0, R1" },
            { name: "MOV", description: "Copies a value to the destination", example: "MOV #5, R0" },
            { name: "SUB", description: "Subtracts the source value from the destination", example: "SUB R0, R1" },
        ],
    },
    {
        name: "One-Operand Instructions",
        description: "These instructions take one operand, each instruction works differently depending on the specific instruction.",
        instructions: [
            { name: "INC", description: "Increases the destination by one", example: "INC R0" },
            { name: "DEC", description: "Decreases the destination by one", example: "DEC R0" },
            { name: "JMP", description: "Jumps to the destination address", example: "JMP target" },
            { name: "CLR", description: "Sets the destination to zero", example: "CLR R0" },
            { name: "TST", description: "Tests a value and updates the condition flags", example: "TST R0" },
            { name: "INPUT", description: "Reads an input value into the destination", example: "INPUT R0" },
            { name: "OUTPUT", description: "Outputs the value of the operand", example: "OUTPUT R0" },
        ],
    },
    {
        name: "Subroutine Instructions",
        description: "These instructions are used to call and return from subroutines.",
        instructions: [
            { name: "JSR", description: "Calls a subroutine and saves return information", example: "JSR R5, addfive" },
            { name: "RTS", description: "Returns from a subroutine", example: "RTS R5" },
        ],
    },
    {
        name: "Zero-Operand Instructions",
        description: "These instructions take no operands.",
        instructions: [
            { name: "HALT", description: "Stops the processor", example: "HALT" },
            { name: "RESET", description: "Resets the processor", example: "RESET" },
        ],
    },
];

/** 
 * Component that handles when a user clicks the external resources button, opens a dropdown menu with links to external resources, 
 * you can continue to add any other useful links that you use to understand PDP-11 instructions, registers, and memory table
 */
export default function ExternalResources (){
    const [quickLinksOpen, setQuickLinksOpen] = useState(false)
    const [resourcesOpen, setResourcesOpen] = useState(false)
    
    return (
        /*** This is the dropdown menu that opens when a user clicks on the Quick Link button after clicking on the External Resources button, 
         * it contains links to external resources for PDP-11 instructions and architecture overview
        */
        <div className="absolute top-full right-0 flex flex-col bg-main-secondary shadow-lg z-50 min-w-max">
            <Button onClick={() => setQuickLinksOpen(!quickLinksOpen)} className="bg-main-secondary py-3 px-2 border-b-2 border-border-primary rounded shadow-lg z-10 w-56">
                Quick Links
            </Button>
            {quickLinksOpen && ( 
                <>
                    <a href="https://joev.org/2020-08-01-a-brief-and-incomplete-history.html" target="_blank" rel="noreferrer" onClick={() => setQuickLinksOpen(false)}
                        className="block bg-main-secondary py-3 px-2 border-b-2 border-border-primary rounded shadow-lg z-10 w-56 text-center text-text-muted hover:bg-main-primary">
                        A Brief History of the PDP-11
                    </a>
                    <a href="https://joev.org/2020-08-10-instructions.html" target="_blank" rel="noreferrer" onClick={() => setQuickLinksOpen(false)}
                        className="block bg-main-secondary py-3 px-2 border-b-2 border-border-primary rounded shadow-lg z-10 w-56 text-center text-text-muted hover:bg-main-primary">
                        PDP-11 Instruction Set
                    </a>
                    <a href="https://joev.org/2020-08-02-basic-architecture.html" target="_blank" rel="noreferrer" onClick={() => setQuickLinksOpen(false)}
                        className="block bg-main-secondary py-3 px-2 border-b-2 border-border-primary rounded shadow-lg z-10 w-56 text-center text-text-muted hover:bg-main-primary">
                        PDP-11 Architecture Overview
                    </a>
                </>
                )}

            {/* This button opens a panel with PDP-11 registers and instructions documentation */}
            <Button onClick={() => setResourcesOpen(true)} className="bg-main-secondary py-3 px-2 border-b-2 border-border-primary rounded shadow-lg z-10 w-56">
                PDP-11 Documentation
            </Button>
            {resourcesOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
                    <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-lg bg-main-primary p-6 text-text-muted shadow-xl">
                        <div className="flex shrink-0 items-center justify-between border-b border-border-primary pb-4">
                            <h2 className="text-xl font-bold">PDP-11 Quick Reference</h2>
                            <Button onClick={() => setResourcesOpen(false)}>Close</Button>
                        </div>
                        <div className="min-h-0 overflow-y-auto">
                            {/* This section contains a brief overview of the PDP-11 registers and flags */}
                            <div className="mt-6 space-y-3">
                                <h3 className="text-lg font-semibold">Registers and Flags</h3>
                                    <ul className="list-disc space-y-2 pl-6">
                                        <li><strong>R0–R5:</strong> General-purpose registers for storing values.</li>
                                        <li><strong>R6 (SP):</strong> The stack pointer, which tracks the stack.</li>
                                        <li><strong>R7 (PC):</strong> The program counter, which tracks instruction execution.</li>
                                        <li><strong>Flags:</strong> N = negative, Z = zero, V = signed overflow, C = carry</li>
                                    </ul>
                            </div>
                            {/* This section contains a table of all the supported PDP-11 instructions, grouped by operand format. Each instruction has a name, description, and example. */}
                            <div className="mt-8 space-y-3">
                                <h3 className="text-lg font-semibold">Instruction Set</h3>
                                <div className="space-y-6">
                                    {instructionGroups.map((group) => (
                                        <section key={group.name} className="space-y-2">
                                            <h4 className="text-base font-semibold">{group.name}</h4>
                                            {group.description && ( 
                                                <p className="text-sm">{group.description}</p>
                                            )}
                                            <div className="overflow-x-auto">
                                                <table className="w-full text-left">
                                                    <thead>
                                                        <tr>
                                                            <th className="border border-border-primary p-2">Instruction</th>
                                                            <th className="border border-border-primary p-2">Description</th>
                                                            <th className="border border-border-primary p-2">Example</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {group.instructions.map((instruction) => (
                                                            <tr key={instruction.name}>
                                                                <td className="border border-border-primary p-2">{instruction.name}</td>
                                                                <td className="border border-border-primary p-2">{instruction.description}</td>
                                                                <td className="border border-border-primary p-2"><code>{instruction.example}</code></td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </section>
                                    ))}
                                </div>
                            </div>
                            </div>
                        </div>
                    </div>
            )}
        </div>
    )
}