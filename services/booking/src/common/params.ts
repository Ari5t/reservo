import { NotFoundException, ParseUUIDPipe } from '@nestjs/common';

/** A path id that is not a UUID cannot name anything: answer 404, like an unknown id. */
export const idParam = () => new ParseUUIDPipe({ exceptionFactory: () => new NotFoundException() });
