import { ValidateBy, type ValidationOptions, isUUID } from 'class-validator';

/**
 * The staff member behind an action, read against the actor type named by
 * `property`: a STAFF actor names one (a UUID), any other actor names none
 * (null or absent).
 */
export const IsActorStaffId = (property: string, options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'isActorStaffId',
      constraints: [property],
      validator: {
        validate: (value: unknown, args) => {
          const actorType = (args?.object as Record<string, unknown> | undefined)?.[property];
          return actorType === 'STAFF' ? isUUID(value, 'loose') : value === null || value === undefined;
        },
      },
    },
    options,
  );
