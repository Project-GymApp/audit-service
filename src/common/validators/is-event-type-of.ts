import { ValidateBy, type ValidationOptions } from 'class-validator';

/** An event type whose first segment is the producer named by `property` on the same object. */
export const IsEventTypeOf = (property: string, options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'isEventTypeOf',
      constraints: [property],
      validator: {
        validate: (value: unknown, args) => {
          const producer = (args?.object as Record<string, unknown> | undefined)?.[property];
          return typeof value === 'string' && typeof producer === 'string' && producer !== '' && value.split('.')[0] === producer;
        },
      },
    },
    options,
  );
