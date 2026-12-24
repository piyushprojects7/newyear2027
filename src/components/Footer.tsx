export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="pp-footer">
      <div className="pp-footer-inner">
        <p className="pp-copyright">&copy; {year} Piyush Projects. All rights reserved.</p>
        <a
          href="https://piyushprojects.pages.dev"
          target="_blank"
          rel="noopener noreferrer"
          className="pp-made-by"
        >
          <img src="/piyush-projects-icon.svg" alt="Piyush Projects" width={20} height={20} />
          <span>This is Developed by Piyush Projects</span>
        </a>
      </div>
    </footer>
  );
}
