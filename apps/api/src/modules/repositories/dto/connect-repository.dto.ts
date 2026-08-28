import { IsString, Matches, MaxLength } from 'class-validator';

export class ConnectRepositoryDto {
  /** "owner/name", e.g. "Utkarsh-Sahni/CodeLensAI". */
  @IsString()
  @MaxLength(140)
  @Matches(/^[\w.-]+\/[\w.-]+$/, {
    message: 'fullName must be in "owner/name" form',
  })
  fullName!: string;
}
