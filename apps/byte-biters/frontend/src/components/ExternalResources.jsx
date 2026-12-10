import { useState } from "react";
import Button from "./Button";

/** 
 * Component that handles when a user clicks the external resources button, opens a dropdown menu with links to external resources, 
 * you can continue to add any other useful links that you use to understand PDP-11 instructions, registers, and memory table
 */
export default function ExternalResources (){
    const [quickLinksOpen, setQuickLinksOpen] = useState(false)

    
    return (
        <div className="absolute top-full right-0 flex flex-col bg-main-secondary shadow-lg z-50 min-w-max">
            <Button onClick={() => setQuickLinksOpen(!quickLinksOpen)} className="bg-main-secondary py-3 px-2 border-b-2 border-border-primary rounded shadow-lg z-10 w-56">
                Quick Links
            </Button>
            {quickLinksOpen && (
                <a href="https://joev.org/2020-08-10-instructions.html" target="_blank"rel="noreferrer" onClick={() => setQuickLinksOpen(false)}
                    className="block bg-main-secondary py-3 px-2 border-b-2 border-border-primary rounded shadow-lg z-10 w-56 text-center text-text-muted hover:bg-main-primary">
                    PDP-11 Instruction Set
                </a>)
            }
        </div>
    )

}