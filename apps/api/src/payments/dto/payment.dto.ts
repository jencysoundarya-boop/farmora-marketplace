import { IsOptional, IsString, MaxLength } from 'class-validator';

export class RecordCodCollectionDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
