import express from "express";
import { compressedMetadataToObject } from '@se-code-bank/workflows-ecosystem'
import { CMTActionToActionWithContexts } from "../utils/workflows/context.js";
import { createAction, findActionsByCode, makeMetadataSafeForWorkflows, newBuilderWorkflow, objectToNewAction, updateAction } from "../utils/workflows/api.js";
import { PrismaClient } from '../prisma/generated/client/index.js'
import { CMTError, workflowsFetch } from "@se-code-bank/cmt-shared-utilities";
import { actionCodeForEvent } from "../utils/courseExecution.js";
import { accessError, authorizeActionState, resolveSectionIdentity, sectionAccess } from "../utils/sectionPermissions.js";
import { authorizeWorkflow, authorizeWorkflowAction } from "../utils/workflowPermissions.js";
import { isInstructor } from "../middleware/requireInstructor.js";

const prisma = new PrismaClient();
const router = express.Router();
export default router

router.use(async (req, _res, next) => {
    try {
        const identity = await resolveSectionIdentity(prisma, req.user);
        if (!identity.professorId) throw accessError("Instructor access required");
        req.user = {...req.user, uid: identity.professorId};
        const parts = req.path.split("/").filter(Boolean);
        if (parts[0] === "editCheckmarkAction") {
            await authorizeActionState(prisma, req.user, req.query.asid, req.query.courseId, workflowsFetch);
        } else if (parts[0] === "publishCourseTemplate") {
            await sectionAccess(prisma, req.user, req.query.courseId, "manageStaff");
            await authorizeActionState(prisma, req.user, req.query.asid, req.query.courseId, workflowsFetch);
        } else if (parts[0] === "editDownloadCourseAction") {
            const course = await prisma.course.findFirst({where: {workflowId: req.body.workflowId}});
            if (!course) throw accessError("Section workflow not found", 404);
            await sectionAccess(prisma, req.user, course.id, "editMaterials");
        } else if (parts[0] === "workflowTemplate" && parts[1]) {
            await authorizeWorkflow(prisma, req.user, parts[1]);
        } else if (parts[0] === "actionTemplate") {
            if (req.method === "GET") await authorizeWorkflow(prisma, req.user, parts[2], {readOnly: true});
            else if (req.method === "POST") {
                if (!isInstructor(req.user)) throw accessError("Instructor access required");
                if (req.body.parentActionId) await authorizeWorkflowAction(prisma, req.user, req.body.parentActionId);
            } else if (parts[1] === "workflow") {
                await authorizeWorkflowAction(prisma, req.user, parts[2]);
            } else {
                await authorizeWorkflowAction(prisma, req.user, parts[2]);
                if (req.body?.nextActionId) await authorizeWorkflowAction(prisma, req.user, req.body.nextActionId);
            }
        } else if (req.method !== "GET" && !isInstructor(req.user)) throw accessError("Instructor access required");
        if (req.body?.rootActionId) await authorizeWorkflowAction(prisma, req.user, req.body.rootActionId);
        next();
    } catch (error) { next(error); }
});

function findActionsWithContextsByCode(actionsWithContexts, code) {
    const matchingActions = [];

    for (const actionWithContexts of actionsWithContexts || []) {
        if (actionWithContexts.processedAction?.parsedMetadata?.code === code)
            matchingActions.push(actionWithContexts);

        matchingActions.push(
            ...findActionsWithContextsByCode(
                actionWithContexts.processedAction?.childActionsWithContexts,
                code
            )
        );
    }
    return matchingActions;
}

// workflow/editCheckmarkAction
router.put("/editCheckmarkAction", async (req, res) => {
    const { asid: actionStateId } = req.query
    const { checked } = req.body
    const workflowsResponse = await workflowsFetch('POST', `/states/handleSubmit`, { actionStateId, stateType: checked ? "completed" : "notStarted" })
    return res.status(200).json(workflowsResponse)
});

router.put("/editDownloadCourseAction", async (req, res) => {
    const {workflowId} = req.body;
    console.log(req.body)
    const actions = await workflowsFetch("GET", `/actions?workflowId=${workflowId}`);
    let possibleDownloadSiteActions = actions.map(action => 
        findActionsByCode(action.childActions, "CHECKMARK_PUBLISH_SITE", null)
    )
    const downloadSiteAction = possibleDownloadSiteActions.filter(action => action.length > 0)

    if (downloadSiteAction.length > 0){
        const workflowsResponse = await workflowsFetch('POST', `/states/handleSubmit`, { actionStateId: downloadSiteAction[0][0].actionStates[0].id, stateType: "completed"})
        return res.status(200).json({workflowsResponse});
    } else 
        return res.status(404).json({error: "Download action not found."})
});

/**
 * GET /workflow/publishedTemplates
 * Gets all the publishd templates that contain part of the search value from the query
 */
router.get("/publishedTemplates", async (req, res) => {
    try {
        const {searchValue} = req.query;
        const tags = await workflowsFetch('GET', `/tags/partial?value=${searchValue}`);
        const publishedTemplates = await Promise.all(tags.flatMap(async tag => 
            Promise.all(tag.workflowAttributes.flatMap(async workflowAttribute => {
                return await prisma.course.findFirst({
                    where: {workflowId: workflowAttribute.id},
                    include: {professors: true},
                })
            }))
        ))
        return res.status(200).json(await publishedTemplates);
    } catch (error) {
        return res.status(500).json({error: error.message})
    }
})

// workflow/publishCourseTemplate
// Not to be confused with meta-templates, these are course-specific templates
router.put("/publishCourseTemplate", async (req, res) => {
    const { asid: actionStateId, courseId} = req.query;
    await workflowsFetch("POST", `/states/handleSubmit`, { actionStateId, stateType: "completed" });

    if (typeof courseId !== "string") {
        throw new CMTError({ userFacingMessage: "courseId was not a string" })
    }

    const course = await prisma.course.findUnique({
        where: { id: parseInt(courseId) },
        include: {professors: true}
    })
    const workflow = await workflowsFetch("GET", `/workflows/${course.workflowId}`);
    const tags = Array.from(workflow.tags.filter(item => !Date.parse(item)));
    const profName = `${course.professors.fname} ${course.professors.lname}`;
    // TODO modify this so we don't have a TOCTOU vuln.
    const date = new Date(); // set up here so we don't have a mismatch later
    [course.name, course.classId, course.season, profName, date, "TangledUpInLiesImAWorkflony"].forEach((elem) => {
        if (!workflow.tags.includes(elem))
            tags.push(elem);
    });
    const metadata = JSON.parse(JSON.stringify(workflow.baseAction.metadata)); // Make a clone of the metadata so we don't modify it directly
    metadata['CMTemplate'] = [course.name, course.classId, course.season, profName, date, "TangledUpInLiesImAWorkflony"];
    metadata['code'] = `CMTemplate_${courseId}`;

    const action = await workflowsFetch("GET", `/states/action/${actionStateId}`);

    await workflowsFetch("PUT", `/actions/${action.action.id}`, {isFrozen: true}); // Make it so the user can't unpublish a site
    await workflowsFetch("PUT", `/workflows/${workflow.id}`, {tags, metadata: makeMetadataSafeForWorkflows(metadata)}); // Update tags so it's searchable

    return res.sendStatus(200)
})

// workflow/workflowTemplate
router.get("/workflowTemplate", async(req, res) => {
    const {tags} = req.query;
    const workflows = await workflowsFetch("GET", `workflows/?tags=${tags}`);
    workflows.forEach(workflow => {
        workflow.baseAction.metadata = compressedMetadataToObject(workflow.baseAction.metadata);
    });
    return res.json({ workflows })
})

// workflow/workflowTemplate
router.post("/workflowTemplate", async(req, res) => {
    const {workflow} = req.body; 
    const professorId = req.user.uid;
    const workflows = await workflowsFetch("GET", "workflows/?tags=WorkflonyFirstTheRestNowhere_CMT_Template");
    workflows.forEach(prevWorkflows => {
        const prevMetaCode = JSON.parse(prevWorkflows.baseAction?.metadata?.code)
        if (prevMetaCode !== "None" && prevMetaCode === workflow.metadata?.code)
            throw new CMTError({ userFacingMessage: "A workflow with this meta-workflow already exists! Please remove the meta-workflow from that workflow and try again." })
    });
    const newWorkflow = await newBuilderWorkflow(workflow, professorId);
    return res.status(200).json({ workflow: newWorkflow });
})

// workflow/workflowTemplate/:workflowId
router.put("/workflowTemplate/:workflowId", async(req, res) => {
    const {name, description, tags, metadata} = req.body; 
    const {workflowId} = req.params;
    const workflows = await workflowsFetch("GET", "workflows/?tags=WorkflonyFirstTheRestNowhere_CMT_Template");
    workflows.forEach(prevWorkflows => {
        const prevMetaCode = JSON.parse(prevWorkflows.baseAction.metadata?.code)
        if (prevMetaCode !== "None" && prevMetaCode === metadata?.code && workflowId !== prevWorkflows.id)
            throw new CMTError({ userFacingMessage: "A workflow with this meta-workflow already exists! Please remove the meta-workflow from that workflow and try again." })
    });
    let safeMetadata = metadata ? makeMetadataSafeForWorkflows(metadata): null;
    if (safeMetadata && Object.keys(safeMetadata).length === 0)
        safeMetadata = null;
    const updatedWorkflow = await workflowsFetch("PUT", `workflows/${workflowId}`, {name:name, description:description, tags: tags, metadata: safeMetadata});
    return res.status(200).json({workflow: updatedWorkflow});
});

router.put("/workflowTemplate/:workflowId/root", async (req, res) => {
    const workflow = await workflowsFetch("PUT", `workflows/${req.params.workflowId}`, {rootActionId: req.body.rootActionId});
    res.json({workflow});
});

router.put("/actionTemplate/workflow/:workflowId/root", async (req, res) => {
    const workflow = await workflowsFetch("PUT", `workflows/action/${req.params.workflowId}`, {rootActionId: req.body.rootActionId});
    res.json({workflow});
});

// workflow/workflowTemplate/:workflowId
router.delete("/workflowTemplate/:workflowId", async(req, res) => {
    const {workflowId} = req.params;
    const msg = await workflowsFetch("DELETE", `workflows/${workflowId}`);
    return res.status(200).json({message: msg})
});

// workflow/actionTemplate/action
router.post("/actionTemplate/action", async (req, res) => {
    const professorId = req.user.uid;
    const {name, description, actionType, metadata, parentActionId} = req.body;
    const newAction = await createAction(professorId, name, description, actionType, metadata, parentActionId);
    return res.status(200).json({action: newAction});
})

// workflow/actionTemplate/workflow
router.post("/actionTemplate/workflow", async (req, res) => {
    const {workflow, parentActionId} = req.body; 
    const professorId = req.user.uid;
    const newWorkflow = await objectToNewAction(workflow, professorId, parentActionId);
    return res.status(200).json({action: newWorkflow});
})

// workflow/actionTemplate/action/:actionId
router.put("/actionTemplate/action/:actionId", async (req, res) => {
    const {actionId} = req.params;
    const {name, description, metadata} = req.body;
    let safeMetadata = metadata ? makeMetadataSafeForWorkflows(metadata) : {} ;
    if (safeMetadata && Object.keys(safeMetadata).length === 0)
        safeMetadata = null;
    const action = await workflowsFetch("PUT", `/actions/${actionId}`, {name:name, description: description, metadata: safeMetadata});
    return res.status(200).json({action: action})
});

// workflow/actionTemplate/workflow/:workflowId
router.put("/actionTemplate/workflow/:workflowId", async (req, res) => {
    const {workflowId} = req.params;
    const {name, description} = req.body;
    const workflow = await workflowsFetch("PUT", `/actions/${workflowId}`, {name:name, description: description});
    return res.status(200).json({action: workflow});
});

// workflow/actionTemplate/action/:actionId
router.delete("/actionTemplate/action/:actionId", async (req, res) => {
    const {actionId} = req.params;
    const msg = await workflowsFetch("DELETE", `/actions/${actionId}`);
    return res.status(200).json({message: msg});
});

// workflow/actionTemplate/workflow/:workflowId
router.delete("/actionTemplate/workflow/:workflowId", async (req, res) => {
    const {workflowId} = req.params;
    const msg = await workflowsFetch("DELETE", `/actions/${workflowId}`);
    return res.status(200).json({message: msg});
})

// workflow/actionTemplate/nextAction/:actionId
router.put("/actionTemplate/nextAction/:actionId", async (req, res) => {
    const {actionId} = req.params;
    const {name, description, nextActionId} = req.body;
    const action = await updateAction(name, description, nextActionId, actionId);
    return res.status(200).json({action: action})
})

// workflow/actionTemplate/workflow/:workflowId
router.get("/actionTemplate/workflow/:workflowId", async (req, res) => {
    const {workflowId} = req.params;
    const actions = await workflowsFetch("GET", `/actions?workflowId=${workflowId}`);
    const actionsWithContexts = actions.map(action => 
        CMTActionToActionWithContexts(action, null, null, req.user?.uid)
    );

    const usedCodes = ["COURSE_SECTION", "NUMBER_STUDENTS", "COURSE_SEMESTER", "COURSE_DAYS", 
        "COURSE_SYLLABUS", "COURSE_START_DATE", "CHECKMARK_PUBLISH_SITE", "COURSE_HOLIDAYS", 
        "START_COURSE", "TEAM_CREATE_COMMUNITY", "TEAM_ADD_STUDENTS", "TEAM_FORMATION", ...Object.values(actionCodeForEvent)].filter(
        code => findActionsWithContextsByCode(actionsWithContexts, code).length > 0
    );

    return res.status(200).json({actions: actionsWithContexts, codes: usedCodes})
})
