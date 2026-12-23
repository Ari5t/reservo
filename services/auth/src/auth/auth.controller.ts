import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { type PublicUser, toPublicUser, UsersService } from '../users/users.service.js';
import { AuthService, type TokenPair } from './auth.service.js';
import { type AuthenticatedRequest, BearerAuthGuard } from './bearer-auth.guard.js';
import {
  type ChangePasswordDto,
  changePasswordDto,
  type LoginDto,
  loginDto,
  type LogoutDto,
  logoutDto,
  type RefreshDto,
  refreshDto,
  type RegisterDto,
  registerDto,
} from '@reservo/contracts';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersService,
  ) {}

  /** Public sign-up creates a client or an owner, never staff. */
  @Post('register')
  async register(@Body(new ZodValidationPipe(registerDto)) body: RegisterDto): Promise<PublicUser> {
    return (await this.users.create(body.email, body.password, body.accountType)) as PublicUser;
  }

  @Post('login')
  @HttpCode(200)
  login(@Body(new ZodValidationPipe(loginDto)) body: LoginDto): Promise<TokenPair> {
    return this.auth.login(body.email, body.password);
  }

  @Post('change-password')
  @HttpCode(200)
  changePassword(
    @Body(new ZodValidationPipe(changePasswordDto)) body: ChangePasswordDto,
  ): Promise<TokenPair> {
    return this.auth.changePassword(body);
  }

  @Post('refresh')
  @HttpCode(200)
  refresh(@Body(new ZodValidationPipe(refreshDto)) body: RefreshDto): Promise<TokenPair> {
    return this.auth.refresh(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Body(new ZodValidationPipe(logoutDto)) body: LogoutDto): Promise<void> {
    return this.auth.logout(body.refreshToken);
  }

  @Get('me')
  @UseGuards(BearerAuthGuard)
  async me(@Req() request: AuthenticatedRequest): Promise<PublicUser> {
    const user = await this.users.findById(request.auth.sub);
    if (!user) throw new UnauthorizedException();
    return toPublicUser(user);
  }
}
