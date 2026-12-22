import { ValidateBy, type ValidationOptions } from 'class-validator';

export const IsNotFarFuture = (ms: number, options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'isNotFarFuture',
      constraints: [ms],
      validator: {
        validate: (value: unknown) => {
          if (typeof value !== 'string') return false;
          const at = Date.parse(value);
          return !Number.isNaN(at) && at - Date.now() <= ms;
        },
      },
    },
    options,
  );
