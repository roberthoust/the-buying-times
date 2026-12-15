import { Helmet } from 'react-helmet-async';
import BlogPostCard from '../components/BlogPostCard';
import styles from './Blog.module.css';

function Blog() {
  const posts = [
    {
      title: 'What Makes a Good Air Fryer?',
      summary: 'A guide to help you choose the perfect air fryer for your needs.',
      slug: 'what-makes-a-good-air-fryer',
      date: 'July 2025',
    },
    {
      title: 'How to Choose a Blender',
      summary: 'Tips on picking a blender that fits your kitchen and lifestyle.',
      slug: 'how-to-choose-a-blender',
      date: 'July 2025',
    },
    {
      title: 'How to Choose the Best SSD',
      summary: 'Learn what really matters when buying an SSD—speed, endurance, and more.',
      slug: 'how-to-choose-best-ssd',
      date: 'July 2025',
    },
  ];

  return (
    <div className={styles.container}>
      <Helmet>
        <title>Blog | Buying Tips & Product Guides | The Buying Times</title>
        <meta
          name="description"
          content="Explore buying guides, product comparisons, and expert tips to help you choose the best tech, kitchen, and lifestyle gear. Updated regularly."
        />
        <link rel="canonical" href="https://thebuyingtimes.vercel.app/blog" />

        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Blog",
            "name": "The Buying Times Blog",
            "description": "Product buying guides, comparisons, and lifestyle tips.",
            "url": "https://thebuyingtimes.vercel.app/blog",
            "blogPost": posts.map((post, index) => ({
              "@type": "BlogPosting",
              "headline": post.title,
              "url": `https://thebuyingtimes.vercel.app/blog/${post.slug}`,
              "datePublished": "2025-07-01",
              "description": post.summary,
              "position": index + 1,
              "author": {
                "@type": "Organization",
                "name": "Buying Times"
              }
            }))
          })}
        </script>
      </Helmet>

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