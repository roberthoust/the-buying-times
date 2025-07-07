import styles from './About.module.css';

function About() {
  return (
    <div className={styles.container}>
      <h1 className={styles.title}>About Buying Times</h1>
      
      <p className={styles.paragraph}>
        Hi! I’m <strong>Robert</strong>, a Computer Science student with a passion for technology, consumer electronics, and clean web design.
        I created <strong>Buying Times</strong> as a space to share honest, detailed product reviews and help people make better buying decisions—while also improving my skills as a developer.
      </p>

      <p className={styles.paragraph}>
        This site is built with <strong>React</strong> and <strong>Node.js</strong>, styled using <strong>CSS Modules</strong>, and powered by structured data and dynamic routing. 
        While a JSON-based system helps organize the reviews, every review is personally customized—each one written and formatted with care, not auto-generated.
      </p>

      <p className={styles.paragraph}>
        Whether you're shopping for tech, home gear, or kitchen tools, I aim to deliver thoughtful, personal insights that are genuinely useful.
      </p>

      <p className={styles.paragraph}>
        Feel free to check out the <strong>Contact</strong> page if you'd like to get in touch, share feedback, or recommend products to review!
      </p>
    </div>
  );
}

export default About;