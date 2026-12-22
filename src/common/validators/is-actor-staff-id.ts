import { ValidateBy, type ValidationOptions, isUUID } from 'class-validator';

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
