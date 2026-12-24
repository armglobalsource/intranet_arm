import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayUnique, IsArray, IsEmail, IsIn, IsInt, IsObject, IsString, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { ORIGENES } from './mailing.rules';

export class AudienciaDto {
  @IsArray() @ArrayUnique() @IsIn(ORIGENES.wix as unknown as string[], { each: true }) wix: string[];
  @IsArray() @ArrayUnique() @IsIn(ORIGENES.gp as unknown as string[], { each: true }) gp: string[];
  @IsArray() @ArrayUnique() @ArrayMaxSize(200) @IsString({ each: true }) @MaxLength(80, { each: true }) paises: string[];
}

/** Qué personas de un envío mostrar. */
export const VISTAS = ['clic', 'sin-clic', 'enviado', 'entregado', 'rebotado', 'fallido', 'pendiente', 'omitido'] as const;
export type Vista = (typeof VISTAS)[number];
export interface Personas { ver: Vista; q?: string; desde: number }

export class ContarDto {
  @IsObject() @ValidateNested() @Type(() => AudienciaDto) audiencia: AudienciaDto;
}

class CorreoDto {
  @IsString() @MinLength(1, { message: 'Escribe el asunto.' }) @MaxLength(150) asunto: string;
  @IsString() @MinLength(1, { message: 'Escribe el nombre del remitente.' }) @MaxLength(80) remitente: string;
  @IsString() html: string;
}

export class PruebaDto extends CorreoDto {
  @IsEmail({}, { message: 'Escribe un correo de prueba válido.' }) para: string;
}

export class CrearCampanaDto extends CorreoDto {
  @IsObject() @ValidateNested() @Type(() => AudienciaDto) audiencia: AudienciaDto;
  /** Total que la persona confirmó en pantalla: si cambió, hay que volver a revisarlo. */
  @IsInt() @Min(1) totalEsperado: number;
}

