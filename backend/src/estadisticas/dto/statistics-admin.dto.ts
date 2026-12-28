import { ArrayNotEmpty, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min, ValidateIf } from 'class-validator';
import { FUNCION_KEYS, type Funcion } from '../campus-access.service';

export class SaveStatisticsNoteDto {
  /** null o ausente: la nota aplica a todos los campus. */
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1) campusId?: number | null;
  /** Cualquier día de la semana; se guarda el lunes. */
  @IsString() @IsNotEmpty() semana: string;
  @IsString() @IsNotEmpty() @MaxLength(500) texto: string;
  /** Volumen inusual: se marca en rojo y no entra en la base de las proyecciones. */
  @IsOptional() @IsBoolean() inusual?: boolean;
}

/** Funciones de una persona en los reportes de un campus. */
export class SaveCampusAccessDto {
  @IsInt() @Min(1) campusId: number;
  @IsArray() @ArrayNotEmpty({ message: 'Elige al menos una función' }) @IsIn(FUNCION_KEYS, { each: true }) funciones: Funcion[];
}

export class AddTeamMemberDto {
  @IsInt() @Min(1) userId: number;
}
