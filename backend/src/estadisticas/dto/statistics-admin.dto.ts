import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min, ValidateIf } from 'class-validator';

export class SaveStatisticsNoteDto {
  /** null o ausente: la nota aplica a todos los campus. */
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1) campusId?: number | null;
  /** Cualquier día de la semana; se guarda el lunes. */
  @IsString() @IsNotEmpty() semana: string;
  @IsString() @IsNotEmpty() @MaxLength(500) texto: string;
  /** Volumen inusual: se marca en rojo y no entra en la base de las proyecciones. */
  @IsOptional() @IsBoolean() inusual?: boolean;
}

export class AddTeamMemberDto {
  @IsInt() @Min(1) userId: number;
}
