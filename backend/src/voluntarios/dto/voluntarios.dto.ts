import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, MinLength, ValidateIf, ValidateNested,
} from 'class-validator';

const DIA = /^\d{4}-\d{2}-\d{2}$/;

export class CrearEquipoDto {
  @IsInt() @Min(1) campusId: number;
  @IsString() @MinLength(2) @MaxLength(80) nombre: string;
  /** Clave del catálogo de áreas de voluntariado. */
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(80) area?: string | null;
}
export class ActualizarEquipoDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) nombre?: string;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(80) area?: string | null;
  /** false: archiva el equipo. Sus convocatorias anteriores se conservan. */
  @IsOptional() @IsBoolean() activo?: boolean;
}
export class MiembroDto { @IsIn(['lider', 'voluntario']) rol: 'lider' | 'voluntario'; }
export class ResponsableDto {
  @IsInt() @Min(1) personaId: number;
  @IsIn(['admin', 'pastor']) tipo: 'admin' | 'pastor';
  @IsBoolean() activo: boolean;
}

export class PedirDisponibilidadDto {
  /** Cualquier día de la semana. */
  @Matches(DIA) semana: string;
}
export class AsignacionDto {
  @IsInt() @Min(1) personaId: number;
  @Matches(DIA) fecha: string;
  @IsString() @IsNotEmpty() @MaxLength(80) clave: string;
}
export class GuardarConvocatoriaDto {
  @Matches(DIA) semana: string;
  @IsString() @MaxLength(300) mensaje: string;
  @IsArray() @ArrayMaxSize(2000) @ValidateNested({ each: true }) @Type(() => AsignacionDto) asignaciones: AsignacionDto[];
  /** true: avisa a los convocados. Una convocatoria publicada no vuelve a borrador. */
  @IsBoolean() publicar: boolean;
  /** Versión que se estaba editando (0 si solo se pidió disponibilidad); null si aún no existía. Evita pisar el trabajo de otra persona. */
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(0) version?: number | null;
}

export class RespuestaDisponibilidadDto {
  @Matches(DIA) fecha: string;
  @IsString() @IsNotEmpty() @MaxLength(80) clave: string;
  @IsBoolean() disponible: boolean;
}
export class DisponibilidadVoluntarioDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(80) @ValidateNested({ each: true }) @Type(() => RespuestaDisponibilidadDto) respuestas: RespuestaDisponibilidadDto[];
}
export class ResponderConvocatoriaDto {
  /** Todos los turnos que se responden juntos. */
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(80) @IsUUID('all', { each: true }) ids: string[];
  @IsBoolean() confirma: boolean;
  @IsOptional() @IsString() @MaxLength(200) motivo?: string;
}
