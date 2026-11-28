import { Controller, Get, Module } from '@nestjs/common';

/**
 * TEST ONLY. Registered only by access-control.e2e-spec.ts, never by AppModule.
 * A protected route that forgot to declare its roles: it must refuse everyone.
 */
@Controller('test-only')
export class TestOnlyController {
  @Get('no-roles')
  noRolesDeclared(): { reached: true } {
    return { reached: true };
  }
}

@Module({ controllers: [TestOnlyController] })
export class TestOnlyModule {}
