import type { TopicContentNode } from 'dmhy-get-api-unofficial';

const tags = {
  paragraph: 'p',
  container: 'div',
  strong: 'strong',
  emphasis: 'em',
  underline: 'u',
  strike: 's',
  blockquote: 'blockquote',
  pre: 'pre',
  code: 'code',
  unorderedList: 'ul',
  orderedList: 'ol',
  listItem: 'li',
  heading: 'h4',
} as const;

export function TopicContent({ nodes }: { nodes: TopicContentNode[] }) {
  return nodes.map((node, index) => {
    switch (node.type) {
      case 'text':
        return node.text;
      case 'break':
        return <br key={index} />;
      case 'image':
        return (
          <span key={index} className="image-placeholder">
            [图片暂不支持{node.alt ? `：${node.alt}` : ''}]
          </span>
        );
      case 'link':
        return (
          <a
            key={index}
            href={node.url}
            rel="noopener noreferrer"
            target="_blank"
          >
            <TopicContent nodes={node.children} />
          </a>
        );
      case 'element': {
        const Tag = tags[node.tag];
        return (
          <Tag key={index}>
            <TopicContent nodes={node.children} />
          </Tag>
        );
      }
    }
  });
}
