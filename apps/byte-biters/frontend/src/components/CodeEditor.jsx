import Editor from "@monaco-editor/react"
import { useEffect, useRef } from "react"

//the code editor! uses monacco but with a custom language (monacco does not support pdp11)
export default function CodeEditor({ code, setCode, diagnostics = [], currentLine = null, onCodeChange }) {
  const editorRef = useRef(null)
  const monacoRef = useRef(null)
  const executionDecorationIds = useRef([])

  useEffect(() => {
    if (!editorRef.current || !monacoRef.current) {
      return
    }

    const model = editorRef.current.getModel()
    if (!model) {
      return
    }

    monacoRef.current.editor.setModelMarkers(
      model,
      "assembler",
      diagnostics.map((diagnostic) => ({
        startLineNumber: diagnostic.lineNumber,
        endLineNumber: diagnostic.lineNumber,
        startColumn: 1,
        endColumn: model.getLineMaxColumn(diagnostic.lineNumber),
        message: diagnostic.message,
        severity: monacoRef.current.MarkerSeverity.Error
      }))
    )
  }, [diagnostics])

  useEffect(() => {
    const editor = editorRef.current
    const model = editor?.getModel()
    const monaco = monacoRef.current
    const lineNumber = Number(currentLine)

    if (!editor || !model || !monaco) {
      return
    }

    const decorations = Number.isInteger(lineNumber) && lineNumber >= 1 && lineNumber <= model.getLineCount()
      ? [{
          range: new monaco.Range(lineNumber, 1, lineNumber, 1),
          options: {glyphMarginClassName: "current-instruction-glyph"}
        }]
      : []

    executionDecorationIds.current = editor.deltaDecorations(
      executionDecorationIds.current,
      decorations
    )
  }, [currentLine])

  //setting up the custom language settings  
  function handleEditorWillMount(monaco) {

    monaco.languages.register({ id: "pdp11" })

    monaco.languages.setMonarchTokensProvider("pdp11", {
      //allows for both upper and lower case instructions
      ignoreCase: true,
      //uses regex to differeniate between different syntax
      tokenizer: {
        root: [
          // Comments
          [/;.*$/, "comment"],

          // Labels (allow indentation)
          [/^\s*[a-zA-Z_]\w*:/, "type.identifier"],

          // Directives
          [/\.(word|byte|ascii|asciz|blkw|end)\b/i, "keyword.directive"],

          // Instructions
          [/\b(MOV|MOVB|ADD|SUB|CMP|CMPB|CLR|INC|DEC|TST|BR|BNE|BEQ|BPL|BMI|BCC|BCS|BIC|JSR|RTS|JMP|HALT|INPUT|OUTPUT)\b/i, "keyword"],

          // Registers
          [/\b(R[0-7]|sp|pc)\b/i, "variable.predefined"],

          // Immediate values
          [/#-?\d+/, "number"],

          // Indirect
          [/@/, "operator"],

          // Auto increment / decrement
          [/\((R[0-7]|SP|PC)\)\+?/i, "type"],
          [/-\((R[0-7]|SP|PC)\)/i, "type"],

          // Octal (PDP-11 default)
          [/\b[0-7]+\b/, "number.octal"],

          // Decimal
          [/\b\d+\b/, "number"],

          // Strings
          [/".*?"/, "string"],

          // Operators / punctuation
          [/[,]/, "delimiter"],
        ]
      }
    })

    //color customization
    monaco.editor.defineTheme("editor-main", {
      base: "vs-dark",
      inherit: true,
      rules: [
        { token: "keyword", foreground: "569CD6" }, //blue
        { token: "keyword.directive", foreground: "4EC9B0" }, //teal
        { token: "variable.predefined", foreground: "C586C0" }, //purple
        { token: "number", foreground: "DCDCAA" }, //yellow-ish
        { token: "number.octal", foreground: "B5CEA8" }, //light green
        { token: "operator", foreground: "FFFFFF" }, //white
        { token: "comment", foreground: "6A9955" }, //dark green
        { token: "string", foreground: "CE9178" }, //brown orange
        { token: "type.identifier", foreground: "4FC1FF" } //bright blue
      ],
      colors: {
        "editor.background": "#14161A",
        "editorLineNumber.foreground": "#8E8E93",
        "editorCursor.foreground": "#ffffff",
        "editor.lineHighlightBackground": "#181B20"
      }
    })
  }

  return (
    <div data-tour="code-editor" className="flex flex-1 h-full">
      {/* monacco editor w/ custom language */}
      <Editor
        height="100%"
        language="pdp11"
        defaultValue="Write PDP11 code here..."
        value={code}
        onChange={(value) => {
          setCode(value || "")
          onCodeChange()
        }}
        beforeMount={handleEditorWillMount}
        onMount={(editor, monaco) => {
          editorRef.current = editor
          monacoRef.current = monaco
        }}
        theme="editor-main"
        options={{
          fontFamily: "monospace",
          fontSize: 14,
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          colorDecorators: false,
          glyphMargin: true
        }}
      />
    </div>
  )
}