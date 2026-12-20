import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Comment, CommentSchema } from '../comments/schemas/comment.schema';
import { Favorite, FavoriteSchema } from '../favorites/schemas/favorite.schema';
import { FbAdminGuard } from '../fb-ingestion/fb-admin.guard';
import {
  Notification,
  NotificationSchema,
} from '../notifications/schemas/notification.schema';
import { Payment, PaymentSchema } from '../payments/schemas/payment.schema';
import { PropertiesModule } from '../properties/properties.module';
import { Property, PropertySchema } from '../properties/schemas/property.schema';
import { SmsModule } from '../sms/sms.module';
import { User, UserSchema } from './schemas/user.schema';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [
    SmsModule,
    PropertiesModule,
    MongooseModule.forFeature([
      { name: User.name, schema: UserSchema },
      { name: Property.name, schema: PropertySchema },
      { name: Favorite.name, schema: FavoriteSchema },
      { name: Notification.name, schema: NotificationSchema },
      { name: Comment.name, schema: CommentSchema },
      { name: Payment.name, schema: PaymentSchema },
    ]),
  ],
  controllers: [UsersController, AdminUsersController],
  providers: [UsersService, AdminUsersService, FbAdminGuard],
  exports: [MongooseModule, UsersService],
})
export class UsersModule {}
