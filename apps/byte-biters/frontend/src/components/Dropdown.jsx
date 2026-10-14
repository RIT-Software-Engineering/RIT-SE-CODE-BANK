import Button from "./Button";
import { useState } from "react"

//dropdown feature for the side panel
export default function Dropdown({name, onSubmit, output = [], active = false}) {
    const [isOpen, setIsOpen] = useState(false)
    const [inputValue, setInputValue] = useState("")

    const hasInput = inputValue.trim() != ""

    const submitInput = (event) => {
        event.preventDefault()
    if (inputValue.trim() === "") {
      return
    }
        onSubmit(inputValue)
        setInputValue("")
    }

  const isVisible = isOpen || active

    return (
    <div className={`bg-main-secondary font-mono ${active ? "border-l-4 border-yellow-400" : ""}`}>
      <Button className={`text-lg p-4 border-border-primary border-b-2 w-full text-left ${active ? "bg-yellow-500 text-black" : ""}`}  onClick={() => setIsOpen(!isOpen)}>{name}</Button>
        
        {isVisible && (
        <div className=" bg-main-primary border-border-primary border-b-2 flex flex-row items-center justify-start p-2">
          {name === "Input" ? (
            <form onSubmit={submitInput} className="flex flex-row items-center gap-2">
        <label htmlFor="input-value">Input:</label>
              <input
                id="input-value"
                value={inputValue}
                onChange={(event) => setInputValue(event.target.value)}
                className="text-white bg-main-secondary border border-border-secondary"
                inputMode="numeric"
              />
              <Button type="submit" variant={hasInput ? "primary" : "secondary"}>Enter</Button>
            </form>
          ) : (
            <div className="flex flex-col gap-1">
              {output.length === 0 ? (
                <span>No output yet</span>
              ) : (
                output.map((item, index) => (
                  <span key={`${item}-${index}`}>0x{item.toString(16).toUpperCase().padStart(4, "0")}</span>
                ))
              )}
            </div>
          )}
        </div>
      )}
        </div>
    )
}