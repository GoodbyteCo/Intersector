# Screen reader regression checks

Run these checks on the deployed site with a native screen reader and a keyboard. Record the browser, reader and versions. Listen to speech or review the reader’s speech log. A focused element in the browser’s accessibility tree can still be silent.

1. Tab to **How Intersector works** and press Enter. Check that all five shortcut labels and examples have distinct word boundaries. Press Escape and check that focus returns to Help.
2. Tab to List 1. The instructions apply to the group, and the placeholder is identified as an example. Submit the empty field twice, pausing between attempts. Expect one correction per attempt. Submit from List 2 while List 1 is empty. Focus and the error should return to List 1.
3. Enter two public watchlists, such as `holopollock` and `qjack`. Add a third list and remove it. Check the names of each field and the Clear or Remove controls. The instructions should not repeat on every field.
4. Start the comparison, then cancel during loading. Check that the reader announces cancellation and that partial results stay hidden. Compare again and let it finish. Expect the visible result count once, without a running commentary on each page fetched.
5. Tab through sources, Edit lists, Download CSV, the import link and the first film. If there are more than 50 matches, activate **Show more films**. Check that focus moves to the first new film and its title and year are spoken.
6. Edit the lists. Alternate between two copies of `director/miranda-july` and a comparison with `director/akira-kurosawa` as the second entry. Repeat several times. Each count, including zero, should match the heading. Listen for a missing count or a late loading message on fast responses.
7. If Letterboxd blocks automatic loading, compare `director/miranda-july` and `actor/miranda-july`. Choose the saved director page in the actor field. Expect the selected and expected roles to be announced before pressing **Combine**. Use **Remove file** and check that focus returns to the same file picker. Choose the correct saved page and listen for the film count.
