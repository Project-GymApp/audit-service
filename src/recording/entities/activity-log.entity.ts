import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('activity_logs')
export class ActivityLog {
  @PrimaryColumn('uuid') id!: string;
  @Column('uuid') tenantId!: string;
  @Column('uuid') eventId!: string;
  @Column('varchar', { length: 40 }) producer!: string;
  @Column('varchar', { length: 100 }) action!: string;
  @Column('varchar', { length: 6 }) actorType!: 'STAFF' | 'SYSTEM' | 'CLIENT' | 'VIRTUE';
  @Column('uuid', { nullable: true }) staffId!: string | null;
  @Column('varchar', { length: 30 }) entityType!: string;
  @Column('uuid', { nullable: true }) entityId!: string | null;
  @Column('varchar', { length: 30, nullable: true }) relatedType!: string | null;
  @Column('uuid', { nullable: true }) relatedId!: string | null;
  @Column('text') description!: string;
  @Column('boolean') recognised!: boolean;
  @PrimaryColumn('timestamptz') occurredAt!: Date;
  @Column('timestamptz', { default: () => 'now()' }) recordedAt!: Date;
}
