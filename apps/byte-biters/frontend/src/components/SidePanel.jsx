import Dropdown from "./Dropdown";

//where logs, inputs, and outputs will go
export default function SidePanel({output, waitingForInput, onInput}){
    return (
        <div data-tour="input-output" className="bg-main-primary min-w-0 flex flex-col flex-1 overflow-auto">
                <Dropdown name="Input" active={waitingForInput} onSubmit={onInput}></Dropdown>
                <Dropdown name="Output" output={output} active={output.length > 0}></Dropdown>
        </div>
    )
}