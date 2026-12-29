/**
 * @file index.ts
 * @description Public exports for user endpoints.
 * @author tkozzer
 * @module users
 */

export { getUser } from "./getUser";
export { getUserAttended } from "./getUserAttended";
export { getUserEdited } from "./getUserEdited";

export type {
  GetUserAttendedParams,
  GetUserEditedParams,
  GetUserParams,
  User,
  UserId,
} from "./types";

export {
  GetUserAttendedParamsSchema,
  GetUserEditedParamsSchema,
  UserIdParamSchema,
  UserSchema,
} from "./validation";
