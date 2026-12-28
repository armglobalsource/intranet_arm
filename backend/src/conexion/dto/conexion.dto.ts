import { Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested,
} from 'class-validator';
import { GRUPOS, VIAS, type Grupo, type Via } from '../conexion.report';

const DIA = /^\d{4}-\d{2}-\d{2}$/;

export class PersonaNuevaDto {
  @IsIn(GRUPOS) grupo: Grupo;
  @IsIn(VIAS) via: Via;
  /** Opcional: a veces solo se sabe con quién vino. */
  @IsOptional() @IsString() @MaxLength(80) nombre?: string;
  @IsOptional() @IsString() @MaxLength(160) detalle?: string;
}

export class EncuentroConexionDto {
  @Matches(DIA) fecha: string;
  @IsString() @IsNotEmpty() @MaxLength(120) encuentro: string;
  /** Confirma que nadie llegó por primera vez (distinto de «todavía no lo ingreso»). */
  @IsBoolean() sinNuevos: boolean;
  @IsArray() @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => PersonaNuevaDto) nuevos: PersonaNuevaDto[];
}

export class GuardarConexionDto {
  @IsInt() @Min(1) campusId: number;
  /** Cualquier día de la semana; se guarda el lunes. */
  @Matches(DIA) semana: string;
  @IsString() @MaxLength(200) lideres: string;
  @IsArray() @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => EncuentroConexionDto) encuentros: EncuentroConexionDto[];
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(0) @Max(100000) paso1?: number | null;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(0) @Max(100000) paso2?: number | null;
  /** true: queda por revisar. false: guarda el avance. */
  @IsBoolean() enviar: boolean;
  /** Versión que se estaba editando; null si aún no existía. Evita pisar el trabajo de otra persona. */
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1) version?: number | null;
}

export class SubirConexionDto {
  /** Versión que se revisó: nadie aprueba cambios que no vio. */
  @IsInt() @Min(1) version: number;
}

export class ObservarConexionDto extends SubirConexionDto {
  @IsString() @IsNotEmpty() @MaxLength(500) observacion: string;
}
