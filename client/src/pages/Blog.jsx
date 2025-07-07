import BlogPostCard from '../components/BlogPostCard';
import styles from './Blog.module.css';

function Blog() {
  const posts = [
    {
      title: 'What Makes a Good Air Fryer?',
      summary: 'A guide to help you choose the perfect air fryer for your needs.',
      slug: 'what-makes-a-good-air-fryer',
      date: 'July 2025'
    },
    {
      title: 'How to Choose a Blender',
      summary: 'Tips on picking a blender that fits your kitchen and lifestyle.',
      slug: 'how-to-choose-a-blender',
      date: 'July 2025'
    },
    {
      title: 'How to Choose the Best SSD',
      summary: 'Learn what really matters when buying an SSD—speed, endurance, and more.',
      slug: 'how-to-choose-best-ssd',
      date: 'July 2025'
    }
  ];

  return (
    <div className={styles.container}>
      <h1 className={styles.pageTitle}>Blog</h1>
      <p className={styles.description}>
        Product buying guides, tech tips, and personal insights to help you make smarter purchasing decisions.
      </p>

      <div className={styles.postList}>
        {posts.map((post) => (
          <BlogPostCard key={post.slug} {...post} />
        ))}
      </div>
    </div>
  );
}

export default Blog;