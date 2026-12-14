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
        content: "You can access external resources for more information about assembly programming.",
        title: "External Resources",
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
    // will be making changes to tour feature. 
    { 
        target: '[data-tour="buttons"]',
        content: "These are buttons that allow you to assemble, run, step forward, step backward, and restart your assembly code.",

    },
    {
        target: '[data-tour="registers"]',
        content: "These are the registers that store values during your assembly code executions.  ",
    }, 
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