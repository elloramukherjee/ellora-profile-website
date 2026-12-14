/** Turns Mongo documents (ObjectIds, Dates) into plain JSON for Client Components. */
export const plain = <T,>(v: T): any => JSON.parse(JSON.stringify(v));
