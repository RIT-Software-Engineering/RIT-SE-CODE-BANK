import { CMTError, workflowsFetch } from "@se-code-bank/cmt-shared-utilities";
import { compressedMetadataToObject } from "@se-code-bank/workflows-ecosystem";

export const WORKFLOWS_API = (process.env.WORKFLOWS_API_URL || 'http://localhost:3001').replace(/\/$/, '')


/**
 * Helper to create action
 * @param {string} userId 
 * @param {string} name 
 * @param {string} description 
 * @param {string} actionType 
 * @param {object} metadata 
 * @param {*|null} parentId 
 * @returns response from /action
 */
export async function createAction(userId, name, description, actionType, metadata, parentId) {
  return await workflowsFetch("POST", "actions", {
    userId: userId,
    name: name || 'New Action',
    description: description || 'No description provided.',
    actionType: actionType || 'simple',
    metadata: makeMetadataSafeForWorkflows(metadata) || {},
    parentActionId: parentId
  })
}

/**
 * Updates an action with relevant data.
 * Either name and description should be filled in or nextActionId.
 *
 * @param {string|null} name 
 * @param {string|null} description 
 * @param {*|null} nextActionId 
 * @param {*} actionId 
 * @returns response from /action 
 */
export async function updateAction(name, description, nextActionId, actionId){
  return await workflowsFetch("PUT", `actions/${actionId}`, {name, description, nextActionId});
}

/**
 * Turns the object (JSON) representation of a workflow into a workflow.
 * 
 * This is intended to work alongside {@link workflowToObject}
 * 
 * After making a workflow, make sure you create a state for whoever will be completing it!
 * 
 * ## Supports simple, complex, and workflow actions
 * 
 * ### Warning
 * This is not intended for editing workflows, and will result in indeterminate behavior.
 * To edit a workflow using its object representation, ensure it follows the format given by
 * `WorkflowToObject`, then provide the object to `differentfunction` TODO: fill this in
 * 
 * ## Data Format
 * Fields will mostly match up exactly with the workflows API, with a couple rules:
 * * There should be no IDs in this object, since it is making a _new_ workflow. Each field that is an ID should be replaced by its full representation.
 *   * This means that the `rootAction` value will have a `nextAction` field with an object representation of the next action. **This recurses**!
 * * While the POST for actions accepts a parent id, any given here will be ignored, since the structure of the object implies parenthood.
 * * While the POST for actions and workflows require user ids, to reduce duplication, this function takes in userId as a parameter. userIds inside of `object` will be ignored.
 * * Because this function uses {@link makeMetadataSafeForWorkflows}, you are free to put arbitrarily complex objects in the workflow or action metadata.
 *   * In order to put the information back into an object upon retrieval, use //TODO: link function
 * 
 * 
 * ### Simple example
 * This would create a workflow with 3 actions, actions 1, 2, and 3, in that order.
 * ```
 * {
 *  userId: "uuidfromyourbackend",
 *  name: "Workflow",
 *  description: "I am Workflow, completer of Actions",
 *  metadata: { key: value },
 *  actions: [
 *    { name: "Action 1", actionType: "simple" },
 *    { name: "Action 2", actionType: "simple" },
 *    { name: "Action 3", actionType: "simple" }
 *  ]
 * }
 * ```
 * 
 * ### Nested workflow example
 * This creates a workflow with an embedded sub-workflow. The nested workflow's actions
 * will be inlined when the workflow is fetched via getFullActionTree.
 * ```
 * {
 *  userId: "uuidfromyourbackend",
 *  name: "Parent Workflow",
 *  actions: [
 *    { name: "First Step", actionType: "simple" },
 *    { 
 *      name: "Nested Sub-Workflow", 
 *      actionType: "workflow",
 *      actions: {
 *        name: "Child Workflow",
 *        actions: [
 *          { name: "Child Step 1", actionType: "simple" },
 *          { name: "Child Step 2", actionType: "simple" }
 *        ]
 *      }
 *    },
 *    { name: "After Nested", actionType: "simple" }
 *  ]
 * }
 * ```
 * 
 * @param {Object} workflow The whole workflow, as shown above.
 * @param {string} ownerId The userId that will be recorded as the workflow's and actions' creator.
 * @returns the response from the "/workflows" POST endpoint
 */
export async function objectToNewWorkflow(workflow, ownerId) {
  if (!workflow.childActions)
    throw new CMTError({ userFacingMessage: `There was a workflow action with no simple action attached. Please contact Kenn Martinez to have this addressed. Action name: ${workflow.name}` })
  if (workflow.childActions.length !== 0 && workflow.childActions[0]) {
    if (workflow.userId || workflow.childActions[0].userId) {
      throw new CMTError({ userFacingMessage: `Cannot create workflow from object ${workflow}: userId is specified either in the workflow or root action. It should not be!` })
    }
  }
  if (!ownerId) {
    throw new CMTError({ userFacingMessage: `Cannot create workflow from object ${workflow}: Missing ownerId argument: ${ownerId}! If you are specifying ownerId in the object, instead pass it as a second argument to this function.` })
  }

  // Create actions
  let rootActionId;
  let previousActionId
  // Start from the end of the list so we can associate each action with the one after it
  for (let index = workflow.childActions.length - 1; index >= 0; index--) {
    const action = workflow.childActions[index]

    const createdAction = await objectToNewAction(action, ownerId, null)

    if (index === 0) rootActionId = createdAction.id

    if (previousActionId) 
      await workflowsFetch("PUT", `actions/${createdAction.id}`, { nextActionId: previousActionId })

    previousActionId = createdAction.id
  }

  // Create workflow
  const createdWorkflow = await workflowsFetch("POST", "workflows", {
    userId: ownerId,
    name: workflow.name,
    description: workflow.description,
    metadata: workflow.metadata ? makeMetadataSafeForWorkflows(workflow.metadata) : {},
    rootActionId: rootActionId,
    // tags: workflow.tags // I remove tags cuz I don't think we need them since there's only one meta-workflow at a time. Future people can change that though 
  })

  return createdWorkflow;
}


/**
 * Function to begin the recursion of a workflow and its' actions.
 * Updates the states if any top-level children are simple actions.
 * TODO this makes a bunch of API calls on our end, we should make an endpoint on workflows to reduce load.
 *
 * @export
 * @async
 * @param {Array<Object>} originalWorkflow - the original workflow that contains actionStates. We reference this to see if we need to update anything
 * @param {Array<Object>} newWorkflow - the new workflow. Since it's identical to the original, we can update an action's state based on the original.
 */
export async function cloneWorkflowState(originalWorkflow, newWorkflow){
  for (let index = 0; index < newWorkflow.length; index++) {
    const action = originalWorkflow[index];
    const newAction = newWorkflow[index];
    if (action.actionType === 'simple' && action.actionStates[0].stateType === 'completed'){
      await workflowsFetch("POST", "/states/handleSubmit", {actionStateId: newAction.actionStates[0].id});
    }
    else {
      if (action.childActions){
        for (let j = 0; j < action.childActions.length; j++) {
          const childAction = action.childActions[j];
          const newChildAction = newAction.childActions[j];
          await cloneStates(childAction, newChildAction);
        }
      }
    }
    
  }
}

/**
 * Actual recursive part of the action state updater
 * Updates the states if any simple actions are completed in the riginal workflow
 * TODO this makes a bunch of API calls on our end, we should make an endpoint on workflows to reduce load.
 *
 * @async
 * @param {Object} action - the original action that we check the status of.
 * @param {Object} newAction - basically a clone of the other action we're checking. We set the state of this one if the original is completed. 
 */
async function cloneStates(action, newAction){
  if (action.actionType === 'simple' && action.actionStates[0].stateType === 'completed'){
    await workflowsFetch("POST", "/states/handleSubmit", {actionStateId: newAction.actionStates[0].id});
  }
  else {
    if (action.childActions){
      for (let j = 0; j < action.childActions.length; j++) {
        const childAction = action.childActions[j];
        const newChildAction = newAction.children[j];
        await cloneStates(childAction, newChildAction);
      }
    }
  }
}

/**
 * Basically the same as the function above but for the Workflow builder.
 * The Workflow Builder never starts with any actions so all that code is cut out.
 * Created so that we can create a workflow without actions unlike when creating a course.
 *
 * @export
 * @async
 * @param {Object} workflow The whole workflow, as shown above.
 * @param {string} ownerId The userId that will be recorded as the workflow's and actions' creator.
 * @returns the response from the "/workflows" POST endpoint
 */
export async function newBuilderWorkflow(workflow, ownerId){
  if (!ownerId) {
    throw Error(`Cannot create workflow from object ${workflow}: Missing ownerId argument: ${ownerId}! If you are specifying ownerId in the object, instead pass it as a second argument to this function.`)
  }

  const createdWorkflow = await workflowsFetch("POST", "workflows", {
    userId: ownerId,
    name: workflow.name,
    description: workflow.description,
    metadata: workflow.metadata ? makeMetadataSafeForWorkflows(workflow.metadata) : {},
    rootActionId: null,
    tags: workflow.tags
  })

  return createdWorkflow;
}

/**
 * Turns the result of a Workflows API "/workflows" GET call into an object.
 * // TODO: make this include all nested things. Unless workflows/
 * @param {Object} workflow 
 * @returns 
 */
export async function workflowToObject(workflow) {
  return {
    ...workflow,
    baseActionId: workflow.id, // Remove these since baseAction/rootAction exists and also has an id field
    rootActionId: null,
  }
}

/**
 * The Workflows API calls .toString on every value of the metadata object passed in.
 * This function converts an arbitrary metadata object into an object where each value is a JSON object, so that .toString doesnt wreck it.
 * Convert back with {@link compressedMetadataToObject}
 * 
 * @param {Object} metadata 
 * @return Metadata object ready to be sent to the Workflows API
 */
export function makeMetadataSafeForWorkflows(metadata) {
  let safeMetadata = {}
  Object.entries(metadata ?? {}).forEach(([key, value]) => {
    safeMetadata[key] = JSON.stringify(value)
  })
  return safeMetadata
}

/**
 * Recursively creates an action and its children.
 * Supports simple, complex, branching, and nested workflow actions
 * 
 * @param {Object} action - Action object
 * @param {string} ownerId - The userId for the action creator
 * @param {string|null} parentActionId - The parent action ID (null for root actions)
 * @returns The created action (or nested workflow's baseAction for workflow actions)
 */
export async function objectToNewAction(action, ownerId, parentActionId) {

  if (action.actionType === "workflow") {
    const nestedWorkflow = await objectToNewWorkflow(action, ownerId)
    
    // If the workflow action is a step in a complex action
    await workflowsFetch("PUT", `actions/${nestedWorkflow.baseActionId}`, { 
      parentActionId: parentActionId 
    })
    
    // Just as a complex action represents its children, the workflows base action represents its children too.
    // But in this case, getting the base action ID isnt as simple, so we format it more nicely
    return { id: nestedWorkflow.baseActionId, workflow: nestedWorkflow }
  }

  // Create simple or complex action
  const createdAction = await workflowsFetch("POST", "actions", {
    ...action,
    userId: ownerId,
    metadata: action.metadata ? makeMetadataSafeForWorkflows(action.metadata) : {},
    parentActionId: parentActionId,
  })

  // Link complex action's children
  if (action.actionType === 'complex'){
    if (action.childActions.length > 0) {
      for (const childAction of [...action.childActions].reverse()) {
        await objectToNewAction(childAction, ownerId, createdAction.id)
      }
    }
    else {
      throw new CMTError({ 
        userFacingMessage: `There was a complex action with no simple actions attached. Please contact Kenn Martinez to have this addressed. Action name: ${action.name}`
      })
    }
  }

  return createdAction
}


/**
 * A recursive function to find all actions with either the matching code or with the matcher
 * Starts from top-level actions and goes through all actions in the tree
 * 
 * @export
 * @param {Array} actions - list of the current actions we're looking at
 * @param {string} code - The code we're trying to find. If matcher is provided, we ignore.
 * @param {RegExp|null} matcher - A specific matcher for what we want. If null, we just use code.
 * @returns {Array} array of all actions whose codes match the code/matched text 
 */
export function findActionsByCode(actions, code, matcher) {
  const actionsWithCode = [];
  if (!matcher)
    matcher = new RegExp(code);

  for (let index = 0; index < actions.length; index++) {
    const action = actions[index];
    if (!action.metadata)
      return null;
    else {
      if (matcher.test(action.metadata?.code)){
        actionsWithCode.push(action);
      }
      if (action.childActions){
        findActionsByCode(action.childActions, code, matcher)?.forEach(childAction => {
          actionsWithCode.push(childAction);
        });
      }
    }
  }
  return actionsWithCode;
}

/**
 * Recursive function to find the workflow from any given action within a workflow
 * We start from the action then work our way back up
 * Currently unused, but maybe will be nice if you need to get the workflow from an action
 *
 * @export
 * @async
 * @param {*} action - the current action we're looking at
 * @returns {Promise<Object>} - The workflow that contains the original action 
 */
export async function findWorkflowFromAction(action){
  // Actions have one of the following: a parentAction, a previousAction, or are a rootAction.
  // They do not share these properties, so we can go through each case and recurse up.
  if (action.parentActionId){
    const parentAction = await workflowsFetch("GET", `/actions/${action.parentActionId}`);
    return findWorkflowFromAction(parentAction); 
  }
  else if (action.previousAction){
    const previousAction = await workflowsFetch("GET", `/actions/${action.previousAction.id}`);
    return findWorkflowFromAction(previousAction);
  }
  else {
    const rootAction = action.rootActionOf;
    const workflow = rootAction ? await workflowsFetch("GET", `/workflows/${rootAction[0].id}`) : null
    return workflow;
  }
}

/**
 * Loads the meta workflow based on the workflow value
 * 
 * @param {string} workflowValue - The workflow value (e.g., "Course Creation Workflow" or "Course Execution Workflow")
 * @returns {Promise<Object>} - The meta workflow corresponding to the given workflow value
 */
export async function loadMetaWorkflow(workflowValue){
    let metaWorkflow;
    const response = await workflowsFetch('GET', `workflows/metadata?key=code&value=${JSON.stringify(workflowValue)}`);
    const workflowBase = response.length > 0 ? response[0] : null;
    const workflowType = workflowValue.replace("Workflow", "").trim().toLowerCase();
    
    if (!workflowBase)
        throw new CMTError({ userFacingMessage: `Unable to find the standard ${workflowType} template. Please contact Kenn Martinez so that it can be set.` });

    let actions;
    if(workflowBase.rootActionId){
        const actionResponse = await workflowsFetch('GET', `actions?workflowId=${workflowBase.id}`);
        function parseMetadata(action){
            action.metadata = compressedMetadataToObject(action.metadata);
            if (action.childActions) for (action of action.childActions) parseMetadata(action);
        }

        actionResponse.forEach(action => parseMetadata(action));
        actions = actionResponse;
    } else{
        throw new CMTError({ userFacingMessage: `${workflowValue} must have at least one simple action. Please contact Kenn Martinez so that one can be added.` });
    }

    const baseAction = workflowBase.baseAction;
    metaWorkflow = {
        name: baseAction.name,
        description: baseAction.description,
        tags: workflowBase.tags?.filter(tag => tag !== "WorkflonyFirstTheRestNowhere_CMT_Template"),
        childActions: actions
    };

    return metaWorkflow;
}
