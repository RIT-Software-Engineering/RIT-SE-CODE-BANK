import { preProcess } from "./pre_process.js";
import { lexer } from "./lexer.js";
import { parseLine } from "./parser.js";
import { encodeLine } from "./encodeLine.js";
import { firstPass } from "./pass1.js";

/**
 * Runs the full two‑pass assembly pipeline on raw source text. Preprocesses
 * the input into cleaned lines, tokenizes and parses each line into an AST (Abstract Syntax Tree),
 * performs pass one to assign addresses and build the symbol table, and then
 * encodes all instructions and directives in pass two. Returns the final
 * flat array of machine‑code words.
 * @param {string} text The raw assembly source code.
 * @return {number[]} The complete list of encoded machine‑code words.
 */
export function assemble(text) {
    return assembleWithSourceMap(text).words;
}

/**
 * Assembles source text and maps each emitted instruction address to its source line.
 * @param {string} text The raw assembly source code
 * @return {{words: number[], instructionLines: {address: number, lineNumber: number}[]}}
 */
export function assembleWithSourceMap(text) {
    const lines = preProcess(text);
    const ast = [];
    const errors = [];

    for(let line of lines) {
        try {
            const tokens = lexer(line.text);
            const parsed = parseLine(tokens);
            parsed.sourceLine = line.lineNumber;
            ast.push(parsed);
        } catch (error) {
            errors.push({
                lineNumber: line.lineNumber,
                message: error.message
            });
        }
    }
    
    const {symbols, annotatedAst} = firstPass(ast);

    //Works as pass two instead of creating a new file
    const words = [];
    const instructionLines = [];
    let lc2 = 0o200;
    for(let data of annotatedAst) {
        try {
            const encoded = encodeLine(data, symbols, lc2);
            if(data.type === "instruction") {
                instructionLines.push({
                    address: 0o200 + words.length * 2,
                    lineNumber: data.sourceLine
                });
            }
            words.push(...encoded);
            lc2 += data.size;
        } catch (error) {
            errors.push({
                lineNumber: data.sourceLine,
                message: error.message
            });
        }
    }

    if(errors.length > 0) {
        const assemblyError = new Error("Assembly failed");
        assemblyError.errors = errors;
        throw assemblyError;
    }

    return {words, instructionLines};
}