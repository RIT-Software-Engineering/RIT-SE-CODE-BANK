import { PrismaClient } from '../prisma/generated/client/index.js';

const prisma = new PrismaClient();

export const TARGET_TYPES = ['holiday', 'session', 'material'];
const MAX_LABEL_LENGTH = 60;

// return a plain text label (the material's label may contain rich text formatting)
function getPlainLabel(text) {
    const plain = String(text ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    return (plain.length > MAX_LABEL_LENGTH) ? plain.slice(0, MAX_LABEL_LENGTH).trimEnd() + '...' : plain;
}

/**
 * Finds the item in the given course and returns the label to display or null if it's not there
 * @param {*} courseId id of the course to search in
 * @param {*} type type of the item (see target types above)
 * @param {*} id (id of the item to find)
 * @returns {Promise<string>|null} the label to display or null
 */
async function findLabel(courseId, type, id) {
    if (type === 'holiday') {
        const holiday = await prisma.holiday.findFirst({where: {id, courseId}});
        return holiday ? getPlainLabel(holiday.name) : null;
    }
    if (type === 'session') {
        const session = await prisma.session.findFirst({where: {id, courseId}});
        return session ? `Session ${session.sessionNum}` : null;
    }
    const material = await prisma.sessionMaterial.findFirst({
        where: {id, active: true, session: {courseId}, NOT: {type: 'Personal Notes'}},
    });
    return material ? getPlainLabel(`${material.type}: ${material.label}`) : null;
}

/**
 * Turns the input from the browser into the format to be stored
 * @param {*} courseId id of the course
 * @param {*} input input from the user
 * @returns the built target or an error message
*/
export async function buildTarget(courseId, input) {
    if (input === null) return {target: null};
    if (typeof input !== 'object' || Array.isArray(input)) return {error: 'Invalid target'};

    const {type, id} = input;
    if (!TARGET_TYPES.includes(type)) return {error: 'Invalid target type'};
    if (!Number.isInteger(id) || id < 1) return {error: 'Invalid target id'};

    const label = await findLabel(courseId, type, id);
    if (!label) return {error: 'That item was not found in this course'};

    return {target: {type, id, label}};
}