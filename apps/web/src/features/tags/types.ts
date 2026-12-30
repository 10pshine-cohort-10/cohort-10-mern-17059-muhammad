export interface TagDto {
  id: string;
  name: string;
  createdAt: string;
}

export interface TagResponse {
  tag: TagDto;
}

export interface TagListResponse {
  tags: TagDto[];
}

export interface CreateTagInput {
  name: string;
}

export interface RenameTagInput {
  name: string;
}
