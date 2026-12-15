import {Joyride, STATUS, EVENTS} from 'react-joyride';

/** 
 * Steps for the tutorial and the order of each step, it will contain the target and content for each step
 * Target: the area of the page that will be highlighted during the tutorial
 * placement: the position of the step box located in the tutorial, only body, input-output and have this property
 * Content: the text that will be displayed during the tutorial
 * */ 
const steps = [
    {
        target: "body",
        content: "Welcome to Byte Biters! This tutorial will guide you through the different areas of the website with information.",
        placement: "center",
        title: "Byte Biters Website Tour",
    },
    {
        target: '[data-tour="file"]',
        content: "You may use the file menu to upload or export assembly code.",
        title: "File Menu",
    },
    {
        target: '[data-tour="external-resources"]',
        content: "You can access resources for more information about assembly programming.",
        title: "Resources",
    },
    {
        target: '[data-tour="code-editor"]',
        content: "This is the code editor where you can write your assembly code. You will also recieve error messages here if your code encounters any issues during assembly.",
        title: "Code Editor",
    },
    {
        target: '[data-tour="input-output"]',
        content: "This is the input/output section where you can enter values and see the results of your assembly code.",
        placement: "left",
        title: "Input/Output",
    },
    {
        target: '[data-tour="assemble"]',
        content: "Assemble your code before running it. This translates the assembly instructions into a program the simulator can execute.",
        title: "Assemble",
    },
    {
        target: '[data-tour="run"]',
        content: "The run button allows you to run the assembled program continuously until it finishes.",
        title: "Run",
    },
    {
        target: '[data-tour="backstep"]',
        content: "The backstep button allows you to move back one instruction and inspect the previous program state.",
        title: "Backstep",
    },
    {
        target: '[data-tour="nextstep"]',
        content: "The nextstep button allows you to execute the next instruction one step at a time.",
        title: "Nextstep",
    },
    {
        target: '[data-tour="restart"]',
        content: "The restart button allows you to reset the program to its starting state so you can run it again.",
        title: "Restart",
    },
    {
        target: '[data-tour="registers-general"]',
        content: "R0 through R5 are general-purpose registers. Their values can change as instructions execute.",
        title: "Registers R0-R5",
    },
    {
        target: '[data-tour="registers-special"]',
        content: "SP is the stack pointer, PC is the program counter, and SR shows the status flags.",
        title: "Special Registers",
    },
    {
        target: '[data-tour="memory"]',
        content: "This is the memory section where you can see the values stored in memory during your assembly code executions.",
        title: "Memory",
    }

]

/**
 * This will display the tutorial for the user, highlight the different areas of the website and provide information about each area. 
 */
export default function Tutorial({ onClose, run }){
    return (
        <Joyride
            steps={steps}
            run={run}
            continuous
            showSkipButton
            callback={({ status, type}) => {
                const tourfinished = 
                status === STATUS.FINISHED ||
                status === STATUS.SKIPPED ||
                type === EVENTS.TOUR_END
                if (tourfinished) {
                    onClose()
                }
            }}
        />
    )
}