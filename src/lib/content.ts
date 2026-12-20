import { getCollection, type CollectionEntry } from 'astro:content';

export type Project = CollectionEntry<'projects'>;
export type Post = CollectionEntry<'blog'>;

function sortPublished<T extends Project | Post>(entries: T[]): T[] {
  const published = entries
    .filter((entry) => !entry.data.draft)
    .sort((a, b) => b.data.order - a.data.order || a.id.localeCompare(b.id));

  const seen = new Map<number, string>();
  for (const { collection, id, data } of published) {
    if (seen.has(data.order)) {
      throw new Error(`${collection}: order ${data.order} 중복 (${seen.get(data.order)}, ${id})`);
    }
    seen.set(data.order, id);
  }
  return published;
}

/** Central public-content query for routes, lists, feeds, and future search. */
export async function getPublishedContent() {
  const [allProjects, allPosts] = await Promise.all([
    getCollection('projects'),
    getCollection('blog'),
  ]);
  const projectById = new Map(allProjects.map((project) => [project.id, project]));

  for (const post of allPosts) {
    const reference = post.data.project;
    if (!reference) continue;

    const project = projectById.get(reference.id);
    if (!project) {
      throw new Error(`${post.id}: project 참조 "${reference.id}"를 찾을 수 없습니다.`);
    }
    if (!post.data.draft && project.data.draft) {
      throw new Error(`${post.id}: 공개 글에서 draft 프로젝트를 연결할 수 없습니다.`);
    }
  }

  const projects = sortPublished(allProjects);
  const posts = sortPublished(allPosts);

  return { projects, posts };
}

export function postsForProject(posts: Post[], projectId: string): Post[] {
  return posts.filter((post) => post.data.project?.id === projectId);
}

export function projectForPost(projects: Project[], post: Post): Project | undefined {
  return projects.find((project) => project.id === post.data.project?.id);
}
